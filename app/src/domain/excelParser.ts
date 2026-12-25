import ExcelJS from 'exceljs'
import { FileInvalidError } from './errors'
import {
  TEMPLATE_V2_OBJECT_TYPES,
  TEMPLATE_V2_REQUIRED_HEADERS,
  type TemplateV2ObjectType,
} from './excelTemplateV2'
import {
  normalizePipelineName,
  parseExcelDate,
  parseLengthCell,
  parsePipeDesignation,
  parseRepairCell,
  parseRepairEntry,
  parseThicknessCell,
  type ParsedRepairItem,
} from './normalization'
import type { ExcelImportMode } from './types'

export const MAX_EXCEL_FILE_BYTES = 100 * 1024 * 1024 // 100 MB (E-2)

export interface ParsedExcelRow {
  row_number: number
  label: string
  line_name: string
  picket_name: string
  group_code?: 'К-1' | 'К-2' | 'К-3' | null
  length_m: number | null
  latitude: string | null
  longitude: string | null
  measured_at: string | null
  points: (number | null)[]
  points_count: number
  repairs: ParsedRepairItem[]
  is_corner: boolean
  is_crossing: boolean
  is_bandage: boolean
  is_angle_marker: boolean
  is_measurable: boolean
  raw_suffix: string
  warnings: string[]
}

export interface ParsedExcelSheet {
  sheet_name: string
  normalized_pipeline_name: string
  status: 'loaded' | 'partial' | 'skipped' | 'failed'
  reason: string
  points_count: number
  rows_total: number
  rows: ParsedExcelRow[]
  skipped_rows: { row_number: number; reason: string; raw_text: string }[]
}

export interface ParsedExcelWorkbook {
  file_name: string
  import_mode: ExcelImportMode
  sheets: ParsedExcelSheet[]
}

function extractCellPrimitive(cell: ExcelJS.Cell): unknown {
  const target = cell.isMerged && cell.master ? cell.master : cell
  const val = target.value
  if (val === null || val === undefined) return null
  if (val instanceof Date) return val
  if (typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean') return val
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined) return val.result
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text ?? '').join('')
    }
    if ('text' in val && typeof val.text === 'string') return val.text
  }
  return String(val)
}

function cellText(cell: ExcelJS.Cell): string {
  const v = extractCellPrimitive(cell)
  return v === null || v === undefined ? '' : String(v).trim()
}

function isInstructionSheet(ws: ExcelJS.Worksheet): boolean {
  const nameLower = ws.name.trim().toLowerCase()
  if (nameLower === 'инструкция' || nameLower.startsWith('инструкц')) return true
  const b1 = cellText(ws.getCell('B1')).toUpperCase()
  return b1.includes('TEMPLATE_VERSION=')
}

function assignBandageLabel(
  rawLabel: string,
  picketKey: string,
  counters: Map<string, number>,
): string {
  const nextCount = (counters.get(picketKey) ?? 0) + 1
  counters.set(picketKey, nextCount)
  if (/бандаж\s*№\s*\d+/i.test(rawLabel)) return rawLabel.trim()
  return `Бандаж №${nextCount}`
}

function parseStrictV2Sheet(ws: ExcelJS.Worksheet): ParsedExcelSheet {
  const sheetName = ws.name.trim()
  const normalizedName = normalizePipelineName(sheetName)

  if (isInstructionSheet(ws)) {
    return {
      sheet_name: sheetName,
      normalized_pipeline_name: normalizedName,
      status: 'skipped',
      reason: 'Инструкционный лист шаблона v2 — пропущен штатно',
      points_count: 0,
      rows_total: 0,
      rows: [],
      skipped_rows: [],
    }
  }

  if (ws.rowCount <= 1) {
    return {
      sheet_name: sheetName,
      normalized_pipeline_name: normalizedName,
      status: 'skipped',
      reason: 'Пустой лист',
      points_count: 0,
      rows_total: 0,
      rows: [],
      skipped_rows: [],
    }
  }

  // Validate strict headers A1:K1
  const headerRow = ws.getRow(1)
  const missingOrWrong: string[] = []
  TEMPLATE_V2_REQUIRED_HEADERS.forEach((expected, idx) => {
    const actual = cellText(headerRow.getCell(idx + 1))
    if (actual.toLowerCase() !== expected.toLowerCase()) {
      missingOrWrong.push(
        `кол. ${String.fromCharCode(65 + idx)}: ожидается «${expected}», получено «${actual || 'пусто'}»`,
      )
    }
  })

  if (missingOrWrong.length > 0) {
    return {
      sheet_name: sheetName,
      normalized_pipeline_name: normalizedName,
      status: 'failed',
      reason: `Нарушена схема строгого шаблона v2 (${missingOrWrong.slice(0, 3).join('; ')}). Используйте шаблон v2 или переключитесь в «Архивный цеховой формат».`,
      points_count: 0,
      rows_total: 0,
      rows: [],
      skipped_rows: [
        {
          row_number: 1,
          reason: `Несовпадение заголовков A1:K1: ${missingOrWrong.join('; ')}`,
          raw_text: TEMPLATE_V2_REQUIRED_HEADERS.map((_, i) => cellText(headerRow.getCell(i + 1))).join(' | '),
        },
      ],
    }
  }

  // Validate contiguous point headers Т. 1 .. Т. N starting at column L (12)
  const pointCols: { index: number; col: number }[] = []
  const maxCol = Math.min(60, Math.max(headerRow.cellCount, ws.columnCount))
  for (let c = 12; c <= maxCol; c += 1) {
    const txt = cellText(headerRow.getCell(c))
    if (!txt) break
    const m = txt.toLowerCase().match(/^т\.?\s*(\d{1,2})$/)
    const expectedIdx = pointCols.length + 1
    if (!m || Number(m[1]) !== expectedIdx) {
      return {
        sheet_name: sheetName,
        normalized_pipeline_name: normalizedName,
        status: 'failed',
        reason: `Нарушена нумерация точек в строке 1: в столбце ${c} ожидается «Т. ${expectedIdx}», получено «${txt}».`,
        points_count: 0,
        rows_total: 0,
        rows: [],
        skipped_rows: [
          {
            row_number: 1,
            reason: `Ожидается «Т. ${expectedIdx}», получено «${txt}»`,
            raw_text: txt,
          },
        ],
      }
    }
    pointCols.push({ index: expectedIdx, col: c })
  }

  if (pointCols.length < 8 || pointCols.length > 44) {
    return {
      sheet_name: sheetName,
      normalized_pipeline_name: normalizedName,
      status: 'failed',
      reason: `Число контрольных точек должно быть от 8 до 44 (обнаружено: ${pointCols.length}).`,
      points_count: pointCols.length,
      rows_total: 0,
      rows: [],
      skipped_rows: [
        {
          row_number: 1,
          reason: `Некорректное число столбцов точек: ${pointCols.length} (требуется 8–44)`,
          raw_text: `Т. 1..Т. ${pointCols.length}`,
        },
      ],
    }
  }

  const parsedRows: ParsedExcelRow[] = []
  const skippedRows: { row_number: number; reason: string; raw_text: string }[] = []
  const bandageCounters = new Map<string, number>()
  let rowsTotal = 0

  for (let r = 2; r <= ws.rowCount; r += 1) {
    const row = ws.getRow(r)
    const rawLine = cellText(row.getCell(1))
    const rawPicket = cellText(row.getCell(2))
    const rawPipe = cellText(row.getCell(3))
    const rawType = cellText(row.getCell(4))

    // Ignore completely empty trailing rows
    if (!rawLine && !rawPicket && !rawPipe && !rawType) continue
    rowsTotal += 1

    // Reject merged cells in data rows
    let mergedCol: number | null = null
    const checkCols = 11 + pointCols.length
    for (let c = 1; c <= checkCols; c += 1) {
      if (row.getCell(c).isMerged) {
        mergedCol = c
        break
      }
    }
    if (mergedCol !== null) {
      skippedRows.push({
        row_number: r,
        reason: `Запрещённая объединённая ячейка (кол. ${mergedCol}) — снимите объединение в шаблоне v2`,
        raw_text: `${rawLine} | ${rawPicket} | ${rawPipe}`,
      })
      continue
    }

    if (!rawLine || !/^\d+$/.test(rawLine) || Number(rawLine) < 1) {
      skippedRows.push({
        row_number: r,
        reason: `Колонка A «Линия»: требуется целое число >= 1 (получено «${rawLine || 'пусто'}»)`,
        raw_text: `${rawLine} | ${rawPicket} | ${rawPipe}`,
      })
      continue
    }
    if (!rawPicket) {
      skippedRows.push({
        row_number: r,
        reason: 'Колонка B «Пикет»: обязательное поле пусто',
        raw_text: `${rawLine} | | ${rawPipe}`,
      })
      continue
    }
    if (!rawPipe) {
      skippedRows.push({
        row_number: r,
        reason: 'Колонка C «Труба»: обязательное поле пусто',
        raw_text: `${rawLine} | ${rawPicket} |`,
      })
      continue
    }

    const matchedType = TEMPLATE_V2_OBJECT_TYPES.find(
      (t) => t.toLowerCase() === rawType.toLowerCase(),
    ) as TemplateV2ObjectType | undefined
    if (!matchedType) {
      skippedRows.push({
        row_number: r,
        reason: `Колонка D «Тип объекта»: недопустимое значение «${rawType || 'пусто'}» (допустимо: ${TEMPLATE_V2_OBJECT_TYPES.join(', ')})`,
        raw_text: `${rawPipe} | ${rawType}`,
      })
      continue
    }

    const rawGroup = cellText(row.getCell(5)).toUpperCase().replace(/^K/, 'К')
    let groupCode: 'К-1' | 'К-2' | 'К-3' | null = null
    if (rawGroup) {
      if (rawGroup === 'К-1' || rawGroup === 'К-2' || rawGroup === 'К-3') {
        groupCode = rawGroup
      } else {
        skippedRows.push({
          row_number: r,
          reason: `Колонка E «Группа критичности»: ожидается К-1, К-2 или К-3 (получено «${rawGroup}»)`,
          raw_text: `${rawPipe} | ${rawGroup}`,
        })
        continue
      }
    }

    const rawLength = extractCellPrimitive(row.getCell(6))
    const parsedLength = parseLengthCell(rawLength)
    if (parsedLength === undefined) {
      skippedRows.push({
        row_number: r,
        reason: `Колонка F «Длина, м»: ожидается число 0.01..500.00 (получено «${String(rawLength)}»)`,
        raw_text: `${rawPipe} | L=${String(rawLength)}`,
      })
      continue
    }

    const lineName = `Линия ${rawLine}`
    const picketName = rawPicket.toLowerCase().startsWith('пк') ? rawPicket : `ПК ${rawPicket}`
    const isBandage = matchedType === 'Бандаж'
    const isCorner = matchedType === 'Угловая'
    const isCrossing = matchedType === 'Переезд'
    const isMeasurable = matchedType !== 'Бандаж' && matchedType !== 'Неизмеряемая'

    const finalLabel = isBandage
      ? assignBandageLabel(rawPipe, `${lineName}|${picketName}`, bandageCounters)
      : rawPipe

    const rawDate = extractCellPrimitive(row.getCell(7))
    const measuredAt = parseExcelDate(rawDate)
    if (rawDate !== null && String(rawDate).trim() !== '' && !measuredAt) {
      skippedRows.push({
        row_number: r,
        reason: `Колонка G «Дата замера»: некорректная дата «${String(rawDate)}» (ожидается ДД.ММ.ГГГГ)`,
        raw_text: `${rawPipe} | ${String(rawDate)}`,
      })
      continue
    }

    const lat = cellText(row.getCell(8)) || null
    const lon = cellText(row.getCell(9)) || null
    const repairs = parseRepairCell(extractCellPrimitive(row.getCell(10)))
    const note = cellText(row.getCell(11))

    // Validate points strictly
    const points: (number | null)[] = []
    let hasAnyPointText = false
    let pointError: string | null = null

    for (const pc of pointCols) {
      const rawPt = extractCellPrimitive(row.getCell(pc.col))
      const ptStr = rawPt === null || rawPt === undefined ? '' : String(rawPt).trim()
      if (ptStr !== '') hasAnyPointText = true
    }

    if (isMeasurable && (measuredAt || hasAnyPointText)) {
      if (!measuredAt) {
        skippedRows.push({
          row_number: r,
          reason: 'Колонка G «Дата замера»: обязательна для измеряемой строки с точками',
          raw_text: finalLabel,
        })
        continue
      }
      for (const pc of pointCols) {
        const rawPt = extractCellPrimitive(row.getCell(pc.col))
        const ptStr = rawPt === null || rawPt === undefined ? '' : String(rawPt).trim()
        if (ptStr === '') {
          pointError = `Пустая ячейка в точке Т.${pc.index} (для недоступной точки укажите «Н/Д»)`
          break
        }
        const parsedPt = parseThicknessCell(rawPt)
        if (parsedPt === undefined) {
          pointError = `Некорректная толщина в точке Т.${pc.index}: «${ptStr}»`
          break
        }
        points.push(parsedPt)
      }
      if (pointError) {
        skippedRows.push({
          row_number: r,
          reason: pointError,
          raw_text: finalLabel,
        })
        continue
      }
    }

    parsedRows.push({
      row_number: r,
      label: finalLabel,
      line_name: lineName,
      picket_name: picketName,
      group_code: groupCode,
      length_m: parsedLength,
      latitude: lat,
      longitude: lon,
      measured_at: isMeasurable ? measuredAt : null,
      points: isMeasurable && points.length > 0 ? points : [],
      points_count: isMeasurable && points.length > 0 ? pointCols.length : 0,
      repairs,
      is_corner: isCorner,
      is_crossing: isCrossing,
      is_bandage: isBandage,
      is_angle_marker: false,
      is_measurable: isMeasurable,
      raw_suffix: note,
      warnings: [],
    })
  }

  return {
    sheet_name: sheetName,
    normalized_pipeline_name: normalizedName,
    status: skippedRows.length > 0 ? 'partial' : 'loaded',
    reason:
      skippedRows.length > 0
        ? `Строгий режим v2: загружено ${parsedRows.length}, отклонено ${skippedRows.length}`
        : `Строгий режим v2: загружено полностью (${parsedRows.length} строк)`,
    points_count: pointCols.length,
    rows_total: rowsTotal,
    rows: parsedRows,
    skipped_rows: skippedRows,
  }
}

interface LegacyDetectedHeaders {
  headerRow: number
  dataStartRow: number
  pipeCol: number
  picketCol: number | null
  lineCol: number | null
  lengthCol: number | null
  dateCol: number | null
  latCol: number | null
  lonCol: number | null
  repairCols: { col: number; yearHint: string | null }[]
  pointCols: { index: number; col: number }[]
}

function detectLegacyHeaders(sheet: ExcelJS.Worksheet): LegacyDetectedHeaders | null {
  const maxScanRows = Math.min(20, sheet.rowCount)
  for (let r = 1; r <= maxScanRows; r += 1) {
    const row = sheet.getRow(r)
    const nextRow = r + 1 <= sheet.rowCount ? sheet.getRow(r + 1) : null
    let pipeCol: number | null = null
    let picketCol: number | null = null
    let lineCol: number | null = null
    let lengthCol: number | null = null
    let strictDateCol: number | null = null
    let fallbackDateCol: number | null = null
    let latCol: number | null = null
    let lonCol: number | null = null
    const repairCols: { col: number; yearHint: string | null }[] = []
    const pointCols: { index: number; col: number }[] = []

    const maxCol = Math.min(90, Math.max(row.cellCount, sheet.columnCount))
    for (let c = 1; c <= maxCol; c += 1) {
      const txt = cellText(row.getCell(c))
      if (!txt) continue
      const lower = txt.toLowerCase().replace(/\s+/g, ' ')

      if (
        pipeCol === null &&
        (/^труб[аы]?(?:$|[\s.,;:()/-])/.test(lower) || lower.includes('№ трубы'))
      ) {
        pipeCol = c
        continue
      }
      if (picketCol === null && (lower.includes('пикет') || lower === 'пк')) {
        picketCol = c
        continue
      }
      if (lineCol === null && (lower.includes('линия') || lower.includes('нитка'))) {
        lineCol = c
        continue
      }
      if (lengthCol === null && lower.includes('длин')) {
        lengthCol = c
        continue
      }
      // FR-050: prioritize explicit 'дата' column over generic 'замер'
      if (strictDateCol === null && lower.includes('дата')) {
        strictDateCol = c
        continue
      }
      if (fallbackDateCol === null && lower.includes('замер') && !lower.includes('точк')) {
        fallbackDateCol = c
        continue
      }
      if (latCol === null && lower.includes('широт')) {
        latCol = c
        continue
      }
      if (lonCol === null && lower.includes('долгот')) {
        lonCol = c
        continue
      }
      if (
        lower.includes('ремонт') ||
        lower.includes('монтаж') ||
        lower.includes('разворот') ||
        lower.includes('история замен')
      ) {
        repairCols.push({ col: c, yearHint: null })
        continue
      }
      // FR-050: year repair columns like "22г.", "23г", "2024г."
      const yearColMatch = lower.match(/^(20\d{2}|\d{2})\s*г\.?$/)
      if (yearColMatch) {
        const yNum = Number(yearColMatch[1])
        const fullYear = yNum < 100 ? 2000 + yNum : yNum
        repairCols.push({ col: c, yearHint: String(fullYear) })
        continue
      }

      const ptMatch = lower.match(/^т\.?\s*(\d{1,2})$/)
      if (ptMatch) {
        const ptIdx = Number(ptMatch[1])
        if (ptIdx >= 1 && ptIdx <= 44) {
          pointCols.push({ index: ptIdx, col: c })
        }
      }
    }

    let dataStartRow = r + 1

    // FR-050: support 2-row headers where sub-row has "Т. 1..Т. N" or plain integers "1..N"
    if (pipeCol !== null && pointCols.length === 0 && nextRow) {
      const subPoints: { index: number; col: number }[] = []
      const subMaxCol = Math.min(90, Math.max(nextRow.cellCount, sheet.columnCount))
      for (let c = 1; c <= subMaxCol; c += 1) {
        const subTxt = cellText(nextRow.getCell(c)).toLowerCase()
        const m = subTxt.match(/^(?:т\.?\s*)?(\d{1,2})$/)
        if (m) {
          const idx = Number(m[1])
          if (idx >= 1 && idx <= 44) {
            subPoints.push({ index: idx, col: c })
          }
        }
      }
      // Verify contiguous sequence starting at 1 with >= 4 points
      subPoints.sort((a, b) => a.index - b.index)
      if (subPoints.length >= 4 && subPoints[0].index === 1) {
        pointCols.push(...subPoints)
        dataStartRow = r + 2
      }
    }

    if (pipeCol !== null && pointCols.length >= 1) {
      pointCols.sort((a, b) => a.index - b.index)
      return {
        headerRow: r,
        dataStartRow,
        pipeCol,
        picketCol,
        lineCol,
        lengthCol,
        dateCol: strictDateCol ?? fallbackDateCol,
        latCol,
        lonCol,
        repairCols,
        pointCols,
      }
    }
  }
  return null
}

function parseLegacyCompatSheet(ws: ExcelJS.Worksheet): ParsedExcelSheet {
  const sheetName = ws.name.trim()
  const normalizedName = normalizePipelineName(sheetName)

  if (isInstructionSheet(ws)) {
    return {
      sheet_name: sheetName,
      normalized_pipeline_name: normalizedName,
      status: 'skipped',
      reason: 'Инструкционный лист — пропущен штатно',
      points_count: 0,
      rows_total: 0,
      rows: [],
      skipped_rows: [],
    }
  }

  if (ws.rowCount <= 1) {
    return {
      sheet_name: sheetName,
      normalized_pipeline_name: normalizedName,
      status: 'skipped',
      reason: 'Пустой лист',
      points_count: 0,
      rows_total: 0,
      rows: [],
      skipped_rows: [],
    }
  }

  const headers = detectLegacyHeaders(ws)
  if (!headers) {
    return {
      sheet_name: sheetName,
      normalized_pipeline_name: normalizedName,
      status: 'skipped',
      reason: 'Служебный лист (отсутствуют заголовки «Труба» и «Т. 1»)',
      points_count: 0,
      rows_total: 0,
      rows: [],
      skipped_rows: [],
    }
  }

  const parsedRows: ParsedExcelRow[] = []
  const skippedRows: { row_number: number; reason: string; raw_text: string }[] = []
  const bandageCounters = new Map<string, number>()
  let currentLine = 'Линия 1'
  let currentPicket = 'ПК 0'
  let lastKnownDate: string | null = null
  let nextPipeIsCornerHint = false
  let rowsTotal = 0

  for (let r = headers.dataStartRow; r <= ws.rowCount; r += 1) {
    const row = ws.getRow(r)
    const rawPipeLabel = cellText(row.getCell(headers.pipeCol))
    const rawPicket = headers.picketCol ? cellText(row.getCell(headers.picketCol)) : ''
    const rawLine = headers.lineCol ? cellText(row.getCell(headers.lineCol)) : ''

    if (rawLine) currentLine = rawLine.startsWith('Линия') ? rawLine : `Линия ${rawLine}`
    if (rawPicket) {
      currentPicket = rawPicket.toLowerCase().startsWith('пк') ? rawPicket : `ПК ${rawPicket}`
    }

    if (!rawPipeLabel) {
      const hasAnyPoint = headers.pointCols.some((pc) => cellText(row.getCell(pc.col)) !== '')
      if (!hasAnyPoint) continue
      rowsTotal += 1
      skippedRows.push({
        row_number: r,
        reason: 'Отсутствует обозначение трубы',
        raw_text: rawPicket || '(пустая ячейка трубы)',
      })
      continue
    }

    rowsTotal += 1

    if (/труб[аы]?\s+отсутств/i.test(rawPipeLabel)) {
      skippedRows.push({
        row_number: r,
        reason: 'Служебная строка «трубы отсутствуют»',
        raw_text: rawPipeLabel,
      })
      continue
    }

    const designation = parsePipeDesignation(rawPipeLabel)
    if (designation.line_name) currentLine = designation.line_name
    if (designation.picket_name) currentPicket = designation.picket_name

    if (designation.is_angle_marker) {
      nextPipeIsCornerHint = true
      const prev = parsedRows.at(-1)
      if (prev && prev.picket_name === currentPicket && !prev.is_bandage) {
        prev.is_corner = true
      }
      parsedRows.push({
        row_number: r,
        label: `${designation.clean_label} (стр.${r})`,
        line_name: currentLine,
        picket_name: currentPicket,
        length_m: null,
        latitude: null,
        longitude: null,
        measured_at: null,
        points: [],
        points_count: 0,
        repairs: [],
        is_corner: false,
        is_crossing: false,
        is_bandage: false,
        is_angle_marker: true,
        is_measurable: false,
        raw_suffix: designation.raw_suffix,
        warnings: [],
      })
      continue
    }

    const rowWarnings: string[] = []

    // FR-050: invalid length produces a warning, NOT a dropped row
    let lengthM: number | null = null
    if (headers.lengthCol) {
      const lenVal = extractCellPrimitive(row.getCell(headers.lengthCol))
      if (lenVal !== null && String(lenVal).trim() !== '') {
        const parsedLen = parseLengthCell(lenVal)
        if (parsedLen === undefined) {
          rowWarnings.push(`Нераспознанная длина трубы «${String(lenVal)}» — сохранено пусто`)
        } else {
          lengthM = parsedLen
        }
      }
    }

    // Parse measurement date (merged via cell.master + fallback non-merged block inheritance)
    let measuredAt: string | null = null
    if (headers.dateCol) {
      const dateVal = extractCellPrimitive(row.getCell(headers.dateCol))
      measuredAt = parseExcelDate(dateVal)
      if (measuredAt) {
        lastKnownDate = measuredAt
      }
    }

    const points: (number | null)[] = []
    let hasAnyNumericOrAccessText = false

    for (const pc of headers.pointCols) {
      const rawPt = extractCellPrimitive(row.getCell(pc.col))
      if (rawPt !== null && String(rawPt).trim() !== '') {
        hasAnyNumericOrAccessText = true
      }
      const parsedPt = parseThicknessCell(rawPt)
      if (parsedPt === undefined) {
        rowWarnings.push(`Нераспознанное значение в точке Т.${pc.index}: «${String(rawPt)}»`)
        points.push(null)
      } else {
        points.push(parsedPt)
      }
    }

    if (!designation.is_bandage && designation.is_measurable && hasAnyNumericOrAccessText && !measuredAt) {
      if (lastKnownDate) {
        measuredAt = lastKnownDate
        rowWarnings.push(`Дата замера унаследована от блока (${lastKnownDate})`)
      } else {
        skippedRows.push({
          row_number: r,
          reason: 'Отсутствует дата замера (и нет предыдущей даты блока)',
          raw_text: rawPipeLabel,
        })
        continue
      }
    }

    // Parse repairs including year-column hints ("22г.", "23г.")
    const repairs: ParsedRepairItem[] = []
    for (const rc of headers.repairCols) {
      const cellVal = extractCellPrimitive(row.getCell(rc.col))
      const items = parseRepairCell(cellVal)
      for (const item of items) {
        if (!item.repair_date && rc.yearHint) {
          const augmented = parseRepairEntry(`${rc.yearHint} ${item.raw_date_label}`)
          repairs.push(augmented ?? { ...item, repair_date: `${rc.yearHint}-06-01` })
        } else {
          repairs.push(item)
        }
      }
    }

    const lat = headers.latCol ? cellText(row.getCell(headers.latCol)) || null : null
    const lon = headers.lonCol ? cellText(row.getCell(headers.lonCol)) || null : null

    // FR-050: Sequential bandage numbering per picket ("Бандаж №1", "Бандаж №2", ...)
    const finalLabel = designation.is_bandage
      ? assignBandageLabel(designation.clean_label, `${currentLine}|${currentPicket}`, bandageCounters)
      : designation.clean_label

    parsedRows.push({
      row_number: r,
      label: finalLabel,
      line_name: currentLine,
      picket_name: currentPicket,
      length_m: lengthM,
      latitude: lat,
      longitude: lon,
      measured_at: measuredAt,
      points: designation.is_bandage || !hasAnyNumericOrAccessText ? [] : points,
      points_count: designation.is_bandage || !hasAnyNumericOrAccessText ? 0 : headers.pointCols.length,
      repairs,
      is_corner: nextPipeIsCornerHint,
      is_crossing: designation.is_crossing,
      is_bandage: designation.is_bandage,
      is_angle_marker: false,
      is_measurable: designation.is_measurable,
      raw_suffix: designation.raw_suffix,
      warnings: rowWarnings,
    })
    nextPipeIsCornerHint = false
  }

  if (parsedRows.length === 0 && skippedRows.length === 0) {
    return {
      sheet_name: sheetName,
      normalized_pipeline_name: normalizedName,
      status: 'skipped',
      reason: 'Лист не содержит строк с трубами',
      points_count: headers.pointCols.length,
      rows_total: 0,
      rows: [],
      skipped_rows: [],
    }
  }

  return {
    sheet_name: sheetName,
    normalized_pipeline_name: normalizedName,
    status: skippedRows.length > 0 ? 'partial' : 'loaded',
    reason:
      skippedRows.length > 0
        ? `Архивный режим: загружено ${parsedRows.length}, пропущено строк: ${skippedRows.length}`
        : `Архивный режим: загружено полностью (${parsedRows.length} строк)`,
    points_count: headers.pointCols.length,
    rows_total: rowsTotal,
    rows: parsedRows,
    skipped_rows: skippedRows,
  }
}

/**
 * Parses an `.xlsx` workbook buffer in either:
 * - `'strict_v2'`: deterministic contractor template v2 (Sheet 1 `Инструкция`, Sheet 2+ strict A..K + Т.1..Т.N)
 * - `'legacy_compat'`: hardened heuristic parser for historical 2022-2026 shop-floor Excel files
 */
export async function parseExcelBuffer(
  buffer: Uint8Array | ArrayBuffer,
  fileName: string,
  mode: ExcelImportMode = 'legacy_compat',
): Promise<ParsedExcelWorkbook> {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  if (!fileName.toLowerCase().endsWith('.xlsx')) {
    throw new FileInvalidError('Поддерживаются только файлы формата .xlsx.')
  }
  if (bytes.byteLength === 0) {
    throw new FileInvalidError('Выбранный файл Excel пуст.')
  }
  if (bytes.byteLength > MAX_EXCEL_FILE_BYTES) {
    throw new FileInvalidError(
      'Размер файла превышает ограничение 100 МБ. Разбейте файл по отдельным пульповодам.',
    )
  }

  const workbook = new ExcelJS.Workbook()
  try {
    const ab = new ArrayBuffer(bytes.byteLength)
    new Uint8Array(ab).set(bytes)
    await workbook.xlsx.load(ab)
  } catch (err) {
    throw new FileInvalidError('Не удалось открыть .xlsx архив. Проверьте целостность файла.', {
      cause: err instanceof Error ? err.message : String(err),
    })
  }

  const sheets = workbook.worksheets.map((ws) =>
    mode === 'strict_v2' ? parseStrictV2Sheet(ws) : parseLegacyCompatSheet(ws),
  )

  return {
    file_name: fileName,
    import_mode: mode,
    sheets,
  }
}
