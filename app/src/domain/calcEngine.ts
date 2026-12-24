import {
  CALC_MODE,
  DEVIATION_DIRECTION,
  PIPE_STATUS,
  REPAIR_TYPE,
  type CriticalityGroupDto,
  type DeviationDirection,
  type FeatureWearFactorDto,
  type PerPointRateDto,
  type PipeStatusCode,
  type PipeStatusDto,
  type RepairRecordDto,
  type WearSectorProfileDto,
  type WearSettingsDto,
} from './types'

const DAYS_PER_MONTH = 30.44

export interface CalcMeasurementSeriesItem {
  id: number
  measured_at: string // YYYY-MM-DD
  points_count: number
  points: (number | null)[] // 0-based array matching point_index 1..N
}

export interface CalcPipeInput {
  pipe_id: number
  is_corner: boolean
  is_crossing: boolean
  is_bandage: boolean
  is_angle_marker: boolean
  is_measurable: boolean
  custom_period_months: number | null
  cascade_rate_mm_year: number
  thresholds: CriticalityGroupDto
  settings: WearSettingsDto
  sectors: WearSectorProfileDto[]
  feature_factors: FeatureWearFactorDto[]
  repairs: RepairRecordDto[]
  measurements: CalcMeasurementSeriesItem[]
  reference_date: string // YYYY-MM-DD ("today" or evaluation date)
}

export interface DeviationCheckResult {
  point_index: number
  forecast_mm: number
  actual_mm: number
  deviation_mm: number
  direction: DeviationDirection
}

function parseIsoDateMs(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, (m || 1) - 1, d || 1)
}

export function monthsBetween(fromIso: string, toIso: string): number {
  const diffDays = (parseIsoDateMs(toIso) - parseIsoDateMs(fromIso)) / 86_400_000
  return diffDays / DAYS_PER_MONTH
}

export function addMonthsFormatted(baseIso: string, addMonths: number): string {
  const dt = new Date(parseIsoDateMs(baseIso))
  const totalMonths = dt.getUTCFullYear() * 12 + dt.getUTCMonth() + Math.max(0, Math.round(addMonths))
  const year = Math.floor(totalMonths / 12)
  const month = (totalMonths % 12) + 1
  return `${String(month).padStart(2, '0')}.${year}`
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
    } else {
      // Wrap around 360 -> 0 (e.g., 315..45)
      if (norm >= start || norm < end) return sector.factor
    }
  }
  return 1.0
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
export function computeOlsSlopePerMonth(samples: { xMonths: number; yThickness: number }[]): number | null {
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

function hasConsecutiveCalendarYears(datesIso: string[], minYears: number): boolean {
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
 * Core deterministic evaluator for a single pipe (FR-7 + CR-1..CR-6).
 */
export function evaluatePipeStatus(input: CalcPipeInput): PipeStatusDto {
  const nowIso = new Date().toISOString()
  const warnings: string[] = []

  // Special non-pipe rows (bandage / angle marker)
  if (input.is_bandage || input.is_angle_marker) {
    return {
      pipe_id: input.pipe_id,
      status_code: PIPE_STATUS.NODATA,
      recommendation: input.is_bandage ? 'Соединение (без замеров)' : 'Угловой маркер',
      due_date: '—',
      remaining_months: null,
      min_thickness_mm: null,
      calc_mode: CALC_MODE.NONE,
      calc_mode_label: 'Не рассчитывается',
      effective_rate_text: '—',
      per_point_rates: [],
      is_approaching: false,
      has_deviation: false,
      deviation_summary: '',
      warnings: [],
      turn_aligned: false,
      recalculated_at: nowIso,
    }
  }

  // Sort repairs chronologically by repair_date
  const datedRepairs = input.repairs
    .filter((r) => Boolean(r.repair_date))
    .toSorted((a, b) => (a.repair_date ?? '').localeCompare(b.repair_date ?? ''))

  const lastInstall = datedRepairs
    .filter((r) => r.repair_type === REPAIR_TYPE.INSTALL)
    .at(-1)

  const turnsAfterInstall = datedRepairs.filter(
    (r) =>
      (r.repair_type === REPAIR_TYPE.TURN || r.repair_type === REPAIR_TYPE.TURN_HALF) &&
      (!lastInstall?.repair_date || (r.repair_date ?? '') >= lastInstall.repair_date),
  )

  // FR-7.8: Non-measurable pipe -> always periodic replacement from last installation date
  if (!input.is_measurable) {
    const periodMonths =
      input.custom_period_months ?? input.thresholds.non_measurable_period_months
    if (!lastInstall?.repair_date) {
      return {
        pipe_id: input.pipe_id,
        status_code: PIPE_STATUS.REPLACE,
        recommendation: 'Заменить трубу (нет даты монтажа)',
        due_date: 'Срочно',
        remaining_months: 0,
        min_thickness_mm: null,
        calc_mode: CALC_MODE.PERIODIC,
        calc_mode_label: 'По периодичности (не измеряется)',
        effective_rate_text: `${periodMonths} мес. от монтажа`,
        per_point_rates: [],
        is_approaching: false,
        has_deviation: false,
        deviation_summary: '',
        warnings: ['Не указана дата монтажа для неизмеряемой трубы.'],
        turn_aligned: false,
        recalculated_at: nowIso,
      }
    }

    const elapsed = monthsBetween(lastInstall.repair_date, input.reference_date)
    const remaining = Math.max(0, Math.floor(periodMonths - elapsed))
    const dueDate = remaining <= 0 ? 'Просрочено' : addMonthsFormatted(lastInstall.repair_date, periodMonths)
    const statusCode: PipeStatusCode = remaining <= 0 ? PIPE_STATUS.REPLACE : PIPE_STATUS.OPERATE

    return {
      pipe_id: input.pipe_id,
      status_code: statusCode,
      recommendation:
        statusCode === PIPE_STATUS.REPLACE
          ? 'Заменить трубу (по периодичности)'
          : 'Продолжить (по периодичности)',
      due_date: dueDate,
      remaining_months: remaining,
      min_thickness_mm: null,
      calc_mode: CALC_MODE.PERIODIC,
      calc_mode_label: 'По периодичности (не измеряется)',
      effective_rate_text: `${periodMonths} мес. от монтажа`,
      per_point_rates: [],
      is_approaching:
        statusCode === PIPE_STATUS.OPERATE && remaining <= input.thresholds.alert_horizon_months,
      has_deviation: false,
      deviation_summary: '',
      warnings: [],
      turn_aligned: false,
      recalculated_at: nowIso,
    }
  }

  // Measurable pipe: filter measurements after last installation & sort chronologically
  const allSorted = input.measurements.toSorted((a, b) =>
    a.measured_at.localeCompare(b.measured_at),
  )
  const relevantMeasurements = lastInstall?.repair_date
    ? allSorted.filter((m) => m.measured_at >= lastInstall.repair_date!)
    : allSorted

  const latest = relevantMeasurements.at(-1)
  if (!latest) {
    return {
      pipe_id: input.pipe_id,
      status_code: PIPE_STATUS.NODATA,
      recommendation: 'Нет данных замера',
      due_date: '—',
      remaining_months: null,
      min_thickness_mm: null,
      calc_mode: CALC_MODE.NONE,
      calc_mode_label: 'Нет замеров',
      effective_rate_text: `${input.cascade_rate_mm_year.toFixed(2)} мм/год`,
      per_point_rates: [],
      is_approaching: false,
      has_deviation: false,
      deviation_summary: '',
      warnings: [],
      turn_aligned: false,
      recalculated_at: nowIso,
    }
  }

  const validLatestValues = latest.points.filter((v): v is number => v !== null)
  if (validLatestValues.length === 0) {
    return {
      pipe_id: input.pipe_id,
      status_code: PIPE_STATUS.REPLACE,
      recommendation: 'Заменить трубу (все точки «Нет доступа»)',
      due_date: 'Срочно',
      remaining_months: 0,
      min_thickness_mm: null,
      calc_mode: CALC_MODE.NONE,
      calc_mode_label: 'Нет доступных точек замера',
      effective_rate_text: 'Все точки «Нет доступа»',
      per_point_rates: [],
      is_approaching: false,
      has_deviation: false,
      deviation_summary: '',
      warnings: ['Все контрольные точки последнего замера имеют статус «Нет доступа».'],
      turn_aligned: false,
      recalculated_at: nowIso,
    }
  }

  const pointsCount = latest.points_count || latest.points.length
  const featureMult = getFeatureMultiplier(
    { is_corner: input.is_corner, is_crossing: input.is_crossing },
    input.feature_factors,
  )

  // Determine if CR-6 historical OLS mode applies
  let useHistorical = false
  let turnAligned = false
  let historicalSeries = relevantMeasurements

  if (turnsAfterInstall.length > 1) {
    warnings.push(
      'Несколько разворотов в истории после последнего монтажа — расчёт переведён в нормативный режим.',
    )
  } else if (input.settings.historical_enabled) {
    const singleTurn = turnsAfterInstall.length === 1 ? turnsAfterInstall[0] : null
    if (singleTurn?.repair_date) {
      const preTurn = relevantMeasurements.filter((m) => m.measured_at < singleTurn.repair_date!)
      const postTurn = relevantMeasurements.filter((m) => m.measured_at >= singleTurn.repair_date!)
      const canAlign =
        pointsCount % 2 === 0 &&
        preTurn.every((m) => (m.points_count || m.points.length) === pointsCount) &&
        postTurn.every((m) => (m.points_count || m.points.length) === pointsCount)

      if (preTurn.length > 0 && !canAlign) {
        warnings.push(
          'Доразворотные замеры не объединены: нечётное или изменившееся число контрольных точек.',
        )
        historicalSeries = postTurn
      } else if (preTurn.length > 0 && canAlign) {
        turnAligned = true
        historicalSeries = [
          ...preTurn.map((m) => {
            const aligned = new Array<number | null>(pointsCount).fill(null)
            for (let i = 1; i <= pointsCount; i += 1) {
              const mapped = alignPointIndexAfterTurn(i, pointsCount)
              aligned[mapped - 1] = m.points[i - 1] ?? null
            }
            return { ...m, points: aligned }
          }),
          ...postTurn,
        ]
      }
    }

    if (
      hasConsecutiveCalendarYears(
        historicalSeries.map((m) => m.measured_at),
        input.settings.min_consecutive_years,
      )
    ) {
      useHistorical = true
    }
  }

  const originDate = historicalSeries[0]?.measured_at ?? latest.measured_at
  const perPointRates: PerPointRateDto[] = []
  let sawThickening = false
  let sawAnomaly = false
  let usedHistoricalPoints = 0

  for (let i = 1; i <= pointsCount; i += 1) {
    const angle = computePointAngle(i, pointsCount, input.settings)
    const sectorFactor = getSectorFactor(angle, input.sectors)
    const normativeRate = Number(
      (input.cascade_rate_mm_year * featureMult * sectorFactor).toFixed(4),
    )

    if (useHistorical) {
      const pointSamples: { xMonths: number; yThickness: number }[] = []
      for (const m of historicalSeries) {
        const val = m.points[i - 1]
        if (val !== null && val !== undefined) {
          pointSamples.push({
            xMonths: monthsBetween(originDate, m.measured_at),
            yThickness: val,
          })
        }
      }
      if (pointSamples.length >= input.settings.min_consecutive_years) {
        const slopeMonth = computeOlsSlopePerMonth(pointSamples)
        if (slopeMonth !== null) {
          usedHistoricalPoints += 1
          if (slopeMonth >= 0) {
            sawThickening = true
            perPointRates.push({
              point_index: i,
              angle_deg: angle,
              rate_mm_per_year: 0,
              source: 'historical',
            })
          } else {
            const rateYear = Number((-slopeMonth * 12).toFixed(4))
            if (rateYear > input.settings.anomaly_rate_threshold_mm_year) {
              sawAnomaly = true
            }
            perPointRates.push({
              point_index: i,
              angle_deg: angle,
              rate_mm_per_year: rateYear,
              source: 'historical',
            })
          }
          continue
        }
      }
    }

    perPointRates.push({
      point_index: i,
      angle_deg: angle,
      rate_mm_per_year: normativeRate,
      source: 'normative',
    })
  }

  if (sawThickening) {
    warnings.push('По истории толщина не уменьшается; проверьте замеры, замену или разворот.')
  }
  if (sawAnomaly) {
    warnings.push(
      `Обнаружена аномально высокая скорость износа (> ${input.settings.anomaly_rate_threshold_mm_year} мм/год).`,
    )
  }

  // Forecast thickness on reference_date for each measured point
  const monthsSinceLatest = Math.max(0, monthsBetween(latest.measured_at, input.reference_date))
  const projectedPoints: { pointIndex: number; tNow: number; rateYear: number }[] = []

  for (let i = 1; i <= pointsCount; i += 1) {
    const val = latest.points[i - 1]
    if (val === null || val === undefined) continue
    const rateYear = perPointRates[i - 1]?.rate_mm_per_year ?? input.cascade_rate_mm_year
    const tNow = Math.max(0, Number((val - (rateYear / 12) * monthsSinceLatest).toFixed(2)))
    projectedPoints.push({ pointIndex: i, tNow, rateYear })
  }

  const effectiveMinT = Number(Math.min(...projectedPoints.map((p) => p.tNow)).toFixed(2))
  const tReplace = input.thresholds.replace_thickness_mm
  const tTurn = input.thresholds.turn_thickness_mm
  const alreadyTurned = turnsAfterInstall.length >= 1

  // Recommendation priority (FR-7.4)
  let statusCode: PipeStatusCode = PIPE_STATUS.OPERATE
  let recommendation = 'Продолжить эксплуатацию'

  if (effectiveMinT <= tReplace) {
    statusCode = PIPE_STATUS.REPLACE
    recommendation = 'Заменить трубу'
  } else if (effectiveMinT <= tTurn) {
    if (alreadyTurned) {
      statusCode = PIPE_STATUS.REPLACE
      recommendation = 'Заменить трубу (разворот уже выполнялся)'
    } else {
      statusCode = PIPE_STATUS.TURN
      recommendation = 'Перевернуть трубу'
    }
  }

  // Remaining months to critical replacement threshold across points with V_i > 0
  const activeRemaining: number[] = []
  const targetThreshold = statusCode === PIPE_STATUS.OPERATE && !alreadyTurned ? tTurn : tReplace
  const targetRemaining: number[] = []

  for (const pt of projectedPoints) {
    if (pt.rateYear > 0) {
      const rateMonth = pt.rateYear / 12
      const remReplace = Math.max(0, Math.floor((pt.tNow - tReplace) / rateMonth))
      activeRemaining.push(remReplace)
      const remTarget = Math.max(0, Math.floor((pt.tNow - targetThreshold) / rateMonth))
      targetRemaining.push(remTarget)
    }
  }

  let remainingMonths: number | null = null
  let dueDate = '—'

  if (statusCode === PIPE_STATUS.REPLACE) {
    remainingMonths = 0
    dueDate = 'Просрочено'
  } else if (statusCode === PIPE_STATUS.TURN) {
    remainingMonths = activeRemaining.length > 0 ? Math.min(...activeRemaining) : 0
    dueDate = addMonthsFormatted(input.reference_date, 0)
  } else if (activeRemaining.length > 0) {
    remainingMonths = Math.min(...activeRemaining)
    const minTargetMonths = Math.min(...targetRemaining)
    dueDate = addMonthsFormatted(input.reference_date, minTargetMonths)
  } else {
    warnings.push('У всех измеренных точек нулевая скорость износа — остаток ресурса не определён.')
  }

  // CR-4 deviation check against immediately preceding measurement
  let deviations: DeviationCheckResult[] = []
  if (relevantMeasurements.length >= 2) {
    const prev = relevantMeasurements[relevantMeasurements.length - 2]
    deviations = evaluateForecastDeviation(prev, latest, perPointRates, input.settings)
  }

  const maxRate = Math.max(...perPointRates.map((r) => r.rate_mm_per_year), 0)
  const yearsCount = new Set(historicalSeries.map((m) => m.measured_at.slice(0, 4))).size
  const isHistoricalFinal = useHistorical && usedHistoricalPoints > 0

  const calcModeLabel = isHistoricalFinal
    ? `По истории (${yearsCount} ${yearsCount === 1 ? 'год' : yearsCount < 5 ? 'года' : 'лет'})`
    : 'По нормативу'

  const effectiveRateText = isHistoricalFinal
    ? `${maxRate.toFixed(2)} мм/год (история)`
    : `${maxRate.toFixed(2)} мм/год`

  const deviationSummary =
    deviations.length > 0
      ? deviations
          .slice(0, 2)
          .map(
            (d) =>
              `Т.${d.point_index}: Δ ${d.deviation_mm > 0 ? '+' : ''}${d.deviation_mm.toFixed(1)} мм (${
                d.direction === DEVIATION_DIRECTION.FASTER
                  ? 'износ быстрее прогноза'
                  : 'толщина выше прогноза'
              })`,
          )
          .join('; ')
      : ''

  return {
    pipe_id: input.pipe_id,
    status_code: statusCode,
    recommendation,
    due_date: dueDate,
    remaining_months: remainingMonths,
    min_thickness_mm: effectiveMinT,
    calc_mode: isHistoricalFinal ? CALC_MODE.HISTORICAL : CALC_MODE.NORMATIVE,
    calc_mode_label: calcModeLabel,
    effective_rate_text: effectiveRateText,
    per_point_rates: perPointRates,
    is_approaching:
      statusCode === PIPE_STATUS.OPERATE &&
      remainingMonths !== null &&
      remainingMonths <= input.thresholds.alert_horizon_months,
    has_deviation: deviations.length > 0,
    deviation_summary: deviationSummary,
    warnings,
    turn_aligned: turnAligned && isHistoricalFinal,
    recalculated_at: nowIso,
  }
}
