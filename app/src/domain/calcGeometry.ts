import {
  DEVIATION_DIRECTION,
  type DeviationDirection,
  type FeatureWearFactorDto,
  type PerPointRateDto,
  type WearSectorPointOverrideDto,
  type WearSectorProfileDto,
  type WearSettingsDto,
} from './types'

export const DAYS_PER_MONTH = 30.44

export interface CalcMeasurementSeriesItem {
  id: number
  measured_at: string // YYYY-MM-DD
  points_count: number
  points: (number | null)[] // 0-based array matching point_index 1..N
}

export interface DeviationCheckResult {
  point_index: number
  forecast_mm: number
  actual_mm: number
  deviation_mm: number
  direction: DeviationDirection
}

export function currentLocalDateIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseIsoDateMs(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, (m || 1) - 1, d || 1)
}

export function monthsBetween(fromIso: string, toIso: string): number {
  const diffDays = (parseIsoDateMs(toIso) - parseIsoDateMs(fromIso)) / 86_400_000
  return diffDays / DAYS_PER_MONTH
}

/**
 * Returns first-of-month ISO string YYYY-MM-01 after adding `addMonths` to `baseIso`.
 * Supports negative or zero `addMonths`.
 */
export function addMonthsIso(baseIso: string, addMonths: number): string {
  const dt = new Date(parseIsoDateMs(baseIso))
  const totalMonths = dt.getUTCFullYear() * 12 + dt.getUTCMonth() + Math.round(addMonths)
  const year = Math.floor(totalMonths / 12)
  const month = ((totalMonths % 12) + 12) % 12 + 1
  return `${year}-${String(month).padStart(2, '0')}-01`
}

export function formatMonthRuFromIso(iso: string | null): string {
  if (!iso || iso.length < 7) return '—'
  const y = iso.slice(0, 4)
  const m = iso.slice(5, 7)
  return `${m}.${y}`
}

export function addMonthsFormatted(baseIso: string, addMonths: number): string {
  return formatMonthRuFromIso(addMonthsIso(baseIso, Math.max(0, Math.round(addMonths))))
}

/**
 * CR-1: Computes clockwise angle (0..360 deg from 12 o'clock) for 1-based point index.
 */
export function computePointAngle(
  pointIndex1Based: number,
  pointsCount: number,
  settings: WearSettingsDto,
): number {
  const step = 360 / Math.max(1, pointsCount)
  const offset =
    settings.angular_offset_mode === 'half_step' ? 0.5 * step : settings.custom_offset_deg
  const raw = ((pointIndex1Based - 1) * step + offset) % 360
  return Number((raw < 0 ? raw + 360 : raw).toFixed(2))
}

/**
 * CR-2: Resolves sector wear multiplier for angle in [0, 360).
 * Supports wrap-around sectors such as [315, 45).
 */
export function getSectorFactor(angleDeg: number, sectors: WearSectorProfileDto[]): number {
  if (sectors.length === 0) return 1.0
  const norm = ((angleDeg % 360) + 360) % 360
  for (const sector of sectors) {
    const start = ((sector.start_deg % 360) + 360) % 360
    const end = ((sector.end_deg % 360) + 360) % 360
    if (start === end) return sector.factor
    if (start < end) {
      if (norm >= start && norm < end) return sector.factor
    } else if (norm >= start || norm < end) {
      return sector.factor
    }
  }
  return 1.0
}

/**
 * FR-054: Resolves effective multiplier for a control point:
 * 1) Explicit per-point override for (pointsCount, pointIndex) if present
 * 2) Otherwise angular sector factor.
 */
export function resolvePointFactor(
  pointIndex1Based: number,
  pointsCount: number,
  angleDeg: number,
  sectors: WearSectorProfileDto[],
  pointOverrides: WearSectorPointOverrideDto[] = [],
): number {
  const hit = pointOverrides.find(
    (ov) => ov.points_count === pointsCount && ov.point_index === pointIndex1Based,
  )
  if (hit) return hit.factor
  return getSectorFactor(angleDeg, sectors)
}

/**
 * FR-054: Validates that sectors form a complete, non-overlapping partition of [0, 360).
 * Returns null if valid, or a Russian error message otherwise.
 */
export function validateSectorsCoverage(
  sectors: { name: string; start_deg: number; end_deg: number; factor: number }[],
): string | null {
  if (sectors.length === 0) {
    return 'Добавьте хотя бы один сектор, покрывающий окружность 0°–360°.'
  }
  const intervals: { start: number; end: number; name: string }[] = []
  for (const s of sectors) {
    if (s.factor < 0) return `Коэффициент сектора «${s.name}» не может быть отрицательным.`
    if (s.start_deg < 0 || s.start_deg >= 360 || s.end_deg < 0 || s.end_deg > 360) {
      return `Углы сектора «${s.name}» должны находиться в диапазоне 0°–360°.`
    }
    if (Math.abs(s.start_deg - s.end_deg) < 0.01 && !(s.start_deg === 0 && s.end_deg === 360)) {
      return `Сектор «${s.name}» имеет нулевую ширину.`
    }
    if (s.start_deg < s.end_deg) {
      intervals.push({ start: s.start_deg, end: s.end_deg, name: s.name })
    } else {
      // Wrap-around sector splits into [start, 360] and [0, end]
      intervals.push({ start: s.start_deg, end: 360, name: s.name })
      if (s.end_deg > 0.01) {
        intervals.push({ start: 0, end: s.end_deg, name: s.name })
      }
    }
  }

  intervals.sort((a, b) => a.start - b.start)
  const eps = 0.02
  if (intervals[0].start > eps) {
    return `Секторы не покрывают начало окружности (пробел 0°–${intervals[0].start.toFixed(1)}°).`
  }
  let cursor = intervals[0].end
  for (let i = 1; i < intervals.length; i += 1) {
    const iv = intervals[i]
    if (iv.start < cursor - eps) {
      return `Обнаружено пересечение секторов около ${iv.start.toFixed(1)}° («${iv.name}»).`
    }
    if (iv.start > cursor + eps) {
      return `Обнаружен непокрытый зазор между ${cursor.toFixed(1)}° и ${iv.start.toFixed(1)}°.`
    }
    cursor = Math.max(cursor, iv.end)
  }
  if (cursor < 360 - eps) {
    return `Секторы не покрывают всю окружность (пробел ${cursor.toFixed(1)}°–360°).`
  }
  return null
}

/**
 * CR-5: Multiplies all active feature factors (corner, crossing, etc.).
 */
export function getFeatureMultiplier(
  flags: { is_corner: boolean; is_crossing: boolean },
  featureFactors: FeatureWearFactorDto[],
): number {
  let mult = 1.0
  for (const ff of featureFactors) {
    if (ff.feature_key === 'is_corner' && flags.is_corner) {
      mult *= ff.factor
    } else if (ff.feature_key === 'is_crossing' && flags.is_crossing) {
      mult *= ff.factor
    }
  }
  return mult
}

/**
 * CR-6: Maps a 1-based point index before a 180-degree turn to its post-turn index.
 * Formula: j = ((i - 1 + N / 2) mod N) + 1.
 */
export function alignPointIndexAfterTurn(pointIndex1Based: number, pointsCount: number): number {
  return ((pointIndex1Based - 1 + pointsCount / 2) % pointsCount) + 1
}

/**
 * CR-6: Computes OLS linear regression slope (mm / month) for (x=months, y=thickness) pairs.
 */
export function computeOlsSlopePerMonth(
  samples: { xMonths: number; yThickness: number }[],
): number | null {
  const n = samples.length
  if (n < 2) return null
  let sumX = 0
  let sumY = 0
  for (const s of samples) {
    sumX += s.xMonths
    sumY += s.yThickness
  }
  const meanX = sumX / n
  const meanY = sumY / n
  let num = 0
  let den = 0
  for (const s of samples) {
    const dx = s.xMonths - meanX
    num += dx * (s.yThickness - meanY)
    den += dx * dx
  }
  if (Math.abs(den) < 1e-9) return null
  return num / den
}

export function hasConsecutiveCalendarYears(datesIso: string[], minYears: number): boolean {
  const years = Array.from(new Set(datesIso.map((d) => Number(d.slice(0, 4))))).toSorted(
    (a, b) => a - b,
  )
  if (years.length < minYears) return false
  let streak = 1
  for (let i = 1; i < years.length; i += 1) {
    if (years[i] === years[i - 1] + 1) {
      streak += 1
      if (streak >= minYears) return true
    } else {
      streak = 1
    }
  }
  return streak >= minYears
}

/**
 * CR-4: Evaluates adequacy deviations between previous measurement forecast and new measurement actuals.
 */
export function evaluateForecastDeviation(
  previous: CalcMeasurementSeriesItem,
  current: CalcMeasurementSeriesItem,
  perPointRates: PerPointRateDto[],
  settings: WearSettingsDto,
): DeviationCheckResult[] {
  const elapsedMonths = monthsBetween(previous.measured_at, current.measured_at)
  if (elapsedMonths <= 0) return []

  const results: DeviationCheckResult[] = []
  const count = Math.min(previous.points.length, current.points.length)
  for (let idx = 0; idx < count; idx += 1) {
    const prevVal = previous.points[idx]
    const currVal = current.points[idx]
    if (prevVal === null || currVal === null) continue

    const rateInfo = perPointRates.find((r) => r.point_index === idx + 1)
    const rateYear = rateInfo?.rate_mm_per_year ?? 4.5
    const forecast = Math.max(0, prevVal - (rateYear / 12) * elapsedMonths)
    const delta = Number((currVal - forecast).toFixed(2))
    const absDelta = Math.abs(delta)
    const pctDelta = forecast > 0.01 ? (absDelta / forecast) * 100 : absDelta > 0 ? 100 : 0

    if (absDelta > settings.deviation_threshold_mm || pctDelta > settings.deviation_threshold_pct) {
      results.push({
        point_index: idx + 1,
        forecast_mm: Number(forecast.toFixed(2)),
        actual_mm: Number(currVal.toFixed(2)),
        deviation_mm: delta,
        direction: delta < 0 ? DEVIATION_DIRECTION.FASTER : DEVIATION_DIRECTION.HIGHER,
      })
    }
  }
  return results
}

/**
 * FR-037: Detects strictly positive wall thickening (fact > prev) on any comparable point
 * between the two most recent post-install measurements (applying 180-deg alignment if a turn occurred between them).
 */
export function detectNegativeDynamics(
  previous: CalcMeasurementSeriesItem,
  current: CalcMeasurementSeriesItem,
  turnedBetween: boolean,
): boolean {
  const count = current.points_count || current.points.length
  const prevCount = previous.points_count || previous.points.length
  if (turnedBetween && (count !== prevCount || count % 2 !== 0)) {
    return false
  }
  const limit = Math.min(previous.points.length, current.points.length)
  for (let i = 1; i <= limit; i += 1) {
    const currVal = current.points[i - 1]
    if (currVal === null || currVal === undefined) continue
    const prevIdx = turnedBetween ? alignPointIndexAfterTurn(i, count) : i
    const prevVal = previous.points[prevIdx - 1]
    if (prevVal === null || prevVal === undefined) continue
    if (currVal > prevVal) {
      return true
    }
  }
  return false
}
