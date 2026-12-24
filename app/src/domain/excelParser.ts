import ExcelJS from 'exceljs'
import { FileInvalidError } from './errors'
import {
  normalizePipelineName,
  parseExcelDate,
  parsePipeDesignation,
  parseRepairCell,
  parseThicknessCell,
  type ParsedRepairItem,
} from './normalization'

export const MAX_EXCEL_FILE_BYTES = 100 * 1024 * 1024 // 100 MB (E-2)

export interface ParsedExcelRow {
  row_number: number
  label: string
  line_name: string
  picket_name: string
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
  sheets: ParsedExcelSheet[]
}

function extractCellPrimitive(cell: ExcelJS.Cell): unknown {
  const target = cell.isMerged && cell.master ? cell.master : cell
  const val = target.value
  if (val === null || val === undefined) return null
  if (val instanceof Date) return val
  if (typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean') return val
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined) {
      return val.result
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text ?? '').join('')
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text
    }
  }
  return String(val)
}

function cellText(cell: ExcelJS.Cell): string {
  const v = extractCellPrimitive(cell)
  return v === null || v === undefined ? '' : String(v).trim()
}

interface DetectedHeaders {
  headerRow: number
  pipeCol: number
  picketCol: number | null
  lineCol: number | null
  lengthCol: number | null
  dateCol: number | null
  latCol: number | null
  lonCol: number | null
  repairCols: number[]
  pointCols: { index: number; col: number }[]
}

function detectHeaders(sheet: ExcelJS.Worksheet): DetectedHeaders | null {
  const maxScanRows = Math.min(20, sheet.rowCount)
  for (let r = 1; r <= maxScanRows; r += 1) {
    const row = sheet.getRow(r)
    let pipeCol: number | null = null
    let picketCol: number | null = null
    let lineCol: number | null = null
    let lengthCol: number | null = null
    let dateCol: number | null = null
    let latCol: number | null = null
    let lonCol: number | null = null
    const repairCols: number[] = []
    const pointCols: { index: number; col: number }[] = []

    const maxCol = Math.min(80, Math.max(row.cellCount, sheet.columnCount))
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
      if (dateCol === null && (lower.includes('дата') || lower.includes('замер'))) {
        dateCol = c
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
      if (lower.includes('ремонт') || lower.includes('монтаж') || lower.includes('разворот')) {
        repairCols.push(c)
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

    if (pipeCol !== null && pointCols.length >= 1) {
      pointCols.sort((a, b) => a.index - b.index)
      return {
        headerRow: r,
        pipeCol,
        picketCol,
        lineCol,
        lengthCol,
        dateCol,
        latCol,
        lonCol,
        repairCols,
        pointCols,
      }
    }
  }
  return null
}

/**
 * Parses a shop-floor `.xlsx` workbook buffer into structured sheets and fault-tolerant rows.
 */
export async function parseExcelBuffer(
  buffer: Uint8Array | ArrayBuffer,
  fileName: string,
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

  const sheets: ParsedExcelSheet[] = []

  for (const ws of workbook.worksheets) {
    const sheetName = ws.name.trim()
    const normalizedName = normalizePipelineName(sheetName)

    if (ws.rowCount <= 1) {
      sheets.push({
        sheet_name: sheetName,
        normalized_pipeline_name: normalizedName,
        status: 'skipped',
        reason: 'Пустой лист',
        points_count: 0,
        rows_total: 0,
        rows: [],
        skipped_rows: [],
      })
      continue
    }

    const headers = detectHeaders(ws)
    if (!headers) {
      sheets.push({
        sheet_name: sheetName,
        normalized_pipeline_name: normalizedName,
        status: 'skipped',
        reason: 'Служебный лист (отсутствуют заголовки «Труба» и «Т. 1»)',
        points_count: 0,
        rows_total: 0,
        rows: [],
        skipped_rows: [],
      })
      continue
    }

    const parsedRows: ParsedExcelRow[] = []
    const skippedRows: { row_number: number; reason: string; raw_text: string }[] = []
    let currentLine = 'Линия 1'
    let currentPicket = 'ПК 0'
    let lastKnownDate: string | null = null
    let nextPipeIsCornerHint = false
    let rowsTotal = 0

    for (let r = headers.headerRow + 1; r <= ws.rowCount; r += 1) {
      const row = ws.getRow(r)
      const rawPipeLabel = cellText(row.getCell(headers.pipeCol))
      const rawPicket = headers.picketCol ? cellText(row.getCell(headers.picketCol)) : ''
      const rawLine = headers.lineCol ? cellText(row.getCell(headers.lineCol)) : ''

      if (rawLine) currentLine = rawLine.startsWith('Линия') ? rawLine : `Линия ${rawLine}`
      if (rawPicket) currentPicket = rawPicket.toLowerCase().startsWith('пк') ? rawPicket : `ПК ${rawPicket}`

      // Skip completely blank rows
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
        // Also hint immediately preceding pipe in same picket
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

      // Parse length
      let lengthM: number | null = null
      if (headers.lengthCol) {
        const lenVal = extractCellPrimitive(row.getCell(headers.lengthCol))
        if (lenVal !== null && String(lenVal).trim() !== '') {
          const parsedLen = parseThicknessCell(lenVal)
          if (parsedLen === undefined) {
            skippedRows.push({
              row_number: r,
              reason: `Нечисловая длина трубы: «${String(lenVal)}»`,
              raw_text: `${rawPipeLabel} | L=${String(lenVal)}`,
            })
            continue
          }
          lengthM = parsedLen
        }
      }

      // Parse measurement date (expands merged cells automatically via cell.master)
      let measuredAt: string | null = null
      if (headers.dateCol) {
        const dateVal = extractCellPrimitive(row.getCell(headers.dateCol))
        measuredAt = parseExcelDate(dateVal)
        if (measuredAt) lastKnownDate = measuredAt
      }

      // Parse points
      const points: (number | null)[] = []
      const rowWarnings: string[] = []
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

      // If measurable pipe has measurement values but no date -> skip row with clear reason (E-5)
      if (!designation.is_bandage && designation.is_measurable && hasAnyNumericOrAccessText && !measuredAt) {
        if (lastKnownDate) {
          // Only inherit if explicitly merged (already handled by cell.master); unmerged missing date is skipped per E-5
          skippedRows.push({
            row_number: r,
            reason: 'Отсутствует дата замера',
            raw_text: rawPipeLabel,
          })
          continue
        }
        skippedRows.push({
          row_number: r,
          reason: 'Отсутствует дата замера',
          raw_text: rawPipeLabel,
        })
        continue
      }

      // Parse repairs
      const repairs: ParsedRepairItem[] = []
      for (const rc of headers.repairCols) {
        repairs.push(...parseRepairCell(extractCellPrimitive(row.getCell(rc))))
      }

      const lat = headers.latCol ? cellText(row.getCell(headers.latCol)) || null : null
      const lon = headers.lonCol ? cellText(row.getCell(headers.lonCol)) || null : null

      parsedRows.push({
        row_number: r,
        label: designation.clean_label,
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
      sheets.push({
        sheet_name: sheetName,
        normalized_pipeline_name: normalizedName,
        status: 'skipped',
        reason: 'Лист не содержит строк с трубами',
        points_count: headers.pointCols.length,
        rows_total: 0,
        rows: [],
        skipped_rows: [],
      })
      continue
    }

    sheets.push({
      sheet_name: sheetName,
      normalized_pipeline_name: normalizedName,
      status: skippedRows.length > 0 ? 'partial' : 'loaded',
      reason:
        skippedRows.length > 0
          ? `Загружено ${parsedRows.length}, пропущено строк: ${skippedRows.length}`
          : `Загружено полностью (${parsedRows.length} строк)`,
      points_count: headers.pointCols.length,
      rows_total: rowsTotal,
      rows: parsedRows,
      skipped_rows: skippedRows,
    })
  }

  return {
    file_name: fileName,
    sheets,
  }
}
