import { REPAIR_TYPE, type RepairType } from './types'

const RUSSIAN_MONTHS: Record<string, number> = {
  янв: 1,
  фев: 2,
  мар: 3,
  апр: 4,
  май: 5,
  мая: 5,
  июн: 6,
  июл: 7,
  авг: 8,
  сен: 9,
  сент: 9,
  окт: 10,
  ноя: 11,
  нояб: 11,
  дек: 12,
}

const naturalRuCollator = new Intl.Collator('ru', {
  numeric: true,
  sensitivity: 'base',
})

/**
 * Natural numeric comparator for Russian hierarchy names:
 * ПВ 1 < ПВ 2 < ПВ 10; ПК 0 < ПК 2 < ПК 10; 1,0,1 < 1,0,2 < 1,0,10.
 */
export function naturalCompareRu(a: string, b: string): number {
  return naturalRuCollator.compare(a, b)
}

export interface ParsedRepairItem {
  repair_date: string | null
  raw_date_label: string
  repair_type: RepairType
  note: string
}

export interface ParsedPipeDesignation {
  clean_label: string
  line_name: string | null
  picket_name: string | null
  is_crossing: boolean
  is_bandage: boolean
  is_angle_marker: boolean
  is_measurable: boolean
  raw_suffix: string
}

/**
 * Normalizes pipeline sheet names so "ПВ №4", "ПВ4", "ПВ 4 " map to the same canonical key.
 */
export function normalizePipelineName(name: string): string {
  return name
    .toLowerCase()
    .replace(/№/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^пв\s*(\d+)/, 'пв$1')
    .replace(/\s+/g, '')
}

/**
 * Parses a numeric thickness value accepting Russian decimal comma and rounding to 0.01.
 * Returns `null` for empty or "Нет доступа" / "Н/Д" markers, `undefined` for unrecognized garbage.
 */
export function parseThicknessCell(raw: unknown): number | null | undefined {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0 || raw > 100) return undefined
    return Math.round(raw * 100) / 100
  }
  const text = String(raw).trim()
  if (!text || text === '-' || text === '—') return null
  const lower = text.toLowerCase()
  if (
    lower.includes('нет доступа') ||
    lower.includes('н/д') ||
    lower.includes('недост') ||
    lower.includes('закоп')
  ) {
    return null
  }
  const normalized = text.replace(/\s+/g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(normalized)) return undefined
  const num = Number(normalized)
  if (!Number.isFinite(num) || num < 0 || num > 100) return undefined
  return Math.round(num * 100) / 100
}

/**
 * Parses a pipe length cell (0.01..500.00 m), tolerating optional trailing "м"/"m" and decimal comma.
 * Returns `null` for empty/dash, `undefined` for unrecognized text or out-of-range numbers.
 */
export function parseLengthCell(raw: unknown): number | null | undefined {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0 || raw > 500) return undefined
    return Math.round(raw * 100) / 100
  }
  const text = String(raw).trim()
  if (!text || text === '-' || text === '—') return null
  const cleaned = text
    .replace(/\s*(?:м|m)\.?$/i, '')
    .replace(/\s+/g, '')
    .replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return undefined
  const num = Number(cleaned)
  if (!Number.isFinite(num) || num <= 0 || num > 500) return undefined
  return Math.round(num * 100) / 100
}

/**
 * Parses shop-floor repair notation such as "06.23 М", "окт.20 М", "02.15 Р", "2022 Р/П", "Р срочно 22г".
 */
export function parseRepairEntry(rawText: string): ParsedRepairItem | null {
  const trimmed = rawText.trim()
  if (!trimmed || trimmed === '-' || trimmed === '—') return null

  let repairType: RepairType = REPAIR_TYPE.OTHER
  if (/р\s*\/\s*п/i.test(trimmed)) {
    repairType = REPAIR_TYPE.TURN_HALF
  } else if (/(?:^|[\s\d.])м(?:$|[\s.,;])/i.test(trimmed) || /монтаж/i.test(trimmed)) {
    repairType = REPAIR_TYPE.INSTALL
  } else if (/(?:^|[\s\d.])р(?:$|[\s.,;])/i.test(trimmed) || /разворот/i.test(trimmed)) {
    repairType = REPAIR_TYPE.TURN
  }

  let repairDate: string | null = null
  const pad2 = (n: number) => String(n).padStart(2, '0')
  const expandYear = (y: number) => (y < 100 ? (y >= 70 ? 1900 + y : 2000 + y) : y)

  const dmy = trimmed.match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/)
  const my = !dmy ? trimmed.match(/(?:^|\s)(\d{1,2})\.(\d{2,4})(?:\s|$)/) : null
  const rusMonth = trimmed.match(/([а-яё]{3,4})\.?\s*(\d{2,4})/i)
  const yearOnly = trimmed.match(/(?:^|\s)(20\d{2}|19\d{2})(?:\s|г|$)/i)
  const shortYearG = trimmed.match(/(\d{2})\s*г\b/i)

  if (dmy) {
    const day = Number(dmy[1])
    const month = Number(dmy[2])
    const year = expandYear(Number(dmy[3]))
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      repairDate = `${year}-${pad2(month)}-${pad2(day)}`
    }
  } else if (my) {
    const month = Number(my[1])
    const year = expandYear(Number(my[2]))
    if (month >= 1 && month <= 12) {
      repairDate = `${year}-${pad2(month)}-01`
    }
  } else if (rusMonth) {
    const key = rusMonth[1].toLowerCase()
    const month = RUSSIAN_MONTHS[key] ?? RUSSIAN_MONTHS[key.slice(0, 3)]
    const year = expandYear(Number(rusMonth[2]))
    if (month) {
      repairDate = `${year}-${pad2(month)}-01`
    }
  } else if (yearOnly) {
    repairDate = `${yearOnly[1]}-06-01`
  } else if (shortYearG) {
    repairDate = `${expandYear(Number(shortYearG[1]))}-06-01`
  }

  return {
    repair_date: repairDate,
    raw_date_label: trimmed,
    repair_type: repairType,
    note: repairType === REPAIR_TYPE.OTHER ? trimmed : '',
  }
}

/**
 * Splits a multi-entry repair cell (separated by newlines or semicolons) into structured repair records.
 */
export function parseRepairCell(raw: unknown): ParsedRepairItem[] {
  if (raw === null || raw === undefined) return []
  const text = String(raw).trim()
  if (!text) return []
  return text
    .split(/[\n;]+/)
    .map((part) => parseRepairEntry(part))
    .filter((item): item is ParsedRepairItem => item !== null)
}

/**
 * Extracts pipe hierarchy hints & special flags from shop-floor pipe label strings.
 */
export function parsePipeDesignation(rawLabel: string): ParsedPipeDesignation {
  const trimmed = rawLabel.trim()
  const lower = trimmed.toLowerCase()
  const isBandage = /бандаж/i.test(lower)
  const isAngleMarker = /^угол(?:$|[\s.,;:()/-])/i.test(lower)
  const isCrossing = /переезд/i.test(lower)
  const isBuried = /закопан[аоы]?/i.test(lower)

  let lineName: string | null = null
  let picketName: string | null = null

  const triple = trimmed.match(/^(\d+)\s*[,./]\s*(\d+)\s*[,./]\s*(\d+)/)
  if (triple) {
    lineName = `Линия ${triple[1]}`
    picketName = `ПК ${triple[2]}`
  }

  const rawSuffix = trimmed
    .replace(/^(\d+)\s*[,./]\s*(\d+)\s*[,./]\s*(\d+)/, '')
    .trim()

  return {
    clean_label: trimmed,
    line_name: lineName,
    picket_name: picketName,
    is_crossing: isCrossing,
    is_bandage: isBandage,
    is_angle_marker: isAngleMarker,
    is_measurable: !isBandage && !isAngleMarker && !isBuried,
    raw_suffix: rawSuffix,
  }
}

/**
 * Converts an Excel date cell value (Date, serial number, DD.MM.YYYY, DD/MM/YYYY, YYYY-MM-DD,
 * YYYY.MM.DD, or Russian month formats) to ISO YYYY-MM-DD.
 */
export function parseExcelDate(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getUTCFullYear()
    if (y < 1990 || y > 2100) return null
    const m = String(raw.getUTCMonth() + 1).padStart(2, '0')
    const d = String(raw.getUTCDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 30000 && raw < 80000) {
    const ms = Date.UTC(1899, 11, 30) + Math.round(raw) * 86_400_000
    const dt = new Date(ms)
    const y = dt.getUTCFullYear()
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
    const d = String(dt.getUTCDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  const text = String(raw).trim()
  if (!text) return null

  const iso = text.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/)
  if (iso) {
    const year = Number(iso[1])
    const month = Number(iso[2])
    const day = Number(iso[3])
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }

  const dmy = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/)
  if (dmy) {
    const day = Number(dmy[1])
    const month = Number(dmy[2])
    const rawY = Number(dmy[3])
    const year = rawY < 100 ? (rawY >= 70 ? 1900 + rawY : 2000 + rawY) : rawY
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }

  const dayRusMonth = text.match(/^(\d{1,2})\s+([а-яё]{3,4})[а-яё.]*\s+(\d{2,4})/i)
  if (dayRusMonth) {
    const day = Number(dayRusMonth[1])
    const key = dayRusMonth[2].toLowerCase()
    const month = RUSSIAN_MONTHS[key] ?? RUSSIAN_MONTHS[key.slice(0, 3)]
    const rawY = Number(dayRusMonth[3])
    const year = rawY < 100 ? 2000 + rawY : rawY
    if (month && day >= 1 && day <= 31 && year >= 1990 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
  }

  const rusMonthYear = text.match(/^([а-яё]{3,4})[а-яё.]*\s*(\d{2,4})$/i)
  if (rusMonthYear) {
    const key = rusMonthYear[1].toLowerCase()
    const month = RUSSIAN_MONTHS[key] ?? RUSSIAN_MONTHS[key.slice(0, 3)]
    const rawY = Number(rusMonthYear[2])
    const year = rawY < 100 ? 2000 + rawY : rawY
    if (month && year >= 1990 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-01`
    }
  }

  return null
}
