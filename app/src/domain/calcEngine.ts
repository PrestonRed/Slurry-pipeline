import {
  addMonthsFormatted,
  addMonthsIso,
  alignPointIndexAfterTurn,
  computeOlsSlopePerMonth,
  computePointAngle,
  currentLocalDateIso,
  detectNegativeDynamics,
  evaluateForecastDeviation,
  formatMonthRuFromIso,
  getFeatureMultiplier,
  getSectorFactor,
  hasConsecutiveCalendarYears,
  monthsBetween,
  resolvePointFactor,
  validateSectorsCoverage,
  type CalcMeasurementSeriesItem,
  type DeviationCheckResult,
} from './calcGeometry'
import {
  CALC_MODE,
  DEVIATION_DIRECTION,
  PIPE_STATUS,
  REPAIR_TYPE,
  type ActionCode,
  type CriticalityGroupDto,
  type FeatureWearFactorDto,
  type PerPointRateDto,
  type PipeStatusCode,
  type PipeStatusDto,
  type ProjectedPointDto,
  type RepairRecordDto,
  type WearSectorPointOverrideDto,
  type WearSectorProfileDto,
  type WearSettingsDto,
} from './types'

export {
  addMonthsFormatted,
  addMonthsIso,
  alignPointIndexAfterTurn,
  computeOlsSlopePerMonth,
  computePointAngle,
  currentLocalDateIso,
  detectNegativeDynamics,
  evaluateForecastDeviation,
  formatMonthRuFromIso,
  getFeatureMultiplier,
  getSectorFactor,
  hasConsecutiveCalendarYears,
  monthsBetween,
  resolvePointFactor,
  validateSectorsCoverage,
  type CalcMeasurementSeriesItem,
  type DeviationCheckResult,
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
  point_overrides?: WearSectorPointOverrideDto[]
  feature_factors: FeatureWearFactorDto[]
  repairs: RepairRecordDto[]
  measurements: CalcMeasurementSeriesItem[]
  reference_date: string // YYYY-MM-DD ("today" or evaluation date)
}

function makeBaseStatus(pipeId: number, referenceDate: string, nowIso: string): PipeStatusDto {
  return {
    pipe_id: pipeId,
    reference_date: referenceDate,
    status_code: PIPE_STATUS.NODATA,
    is_emergency: false,
    has_negative_dynamics: false,
    approaching_action: null,
    next_action_code: null,
    recommendation: 'Нет данных замера',
    due_date: '—',
    due_date_iso: null,
    remaining_months: null,
    min_thickness_mm: null,
    limiting_point_index: null,
    last_measured_at: null,
    last_measured_min_mm: null,
    projected_points: [],
    calc_mode: CALC_MODE.NONE,
    calc_mode_label: 'Нет замеров',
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

/**
 * Core deterministic evaluator for a single pipe (FR-7 + CR-1..CR-6 + FR-036..FR-054).
 */
export function evaluatePipeStatus(input: CalcPipeInput): PipeStatusDto {
  const nowIso = new Date().toISOString()
  const refDate = input.reference_date || currentLocalDateIso()
  const refMonthIso = addMonthsIso(refDate, 0)
  const warnings: string[] = []
  const pointOverrides = input.point_overrides ?? []

  // Special non-pipe rows (bandage / angle marker)
  if (input.is_bandage || input.is_angle_marker) {
    return {
      ...makeBaseStatus(input.pipe_id, refDate, nowIso),
      recommendation: input.is_bandage ? 'Соединение (без замеров)' : 'Угловой маркер',
      calc_mode_label: 'Не рассчитывается',
    }
  }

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

  // FR-7.8: Non-measurable pipe -> periodic replacement from last installation date
  if (!input.is_measurable) {
    const periodMonths =
      input.custom_period_months ?? input.thresholds.non_measurable_period_months
    if (!lastInstall?.repair_date) {
      return {
        ...makeBaseStatus(input.pipe_id, refDate, nowIso),
        status_code: PIPE_STATUS.REPLACE,
        next_action_code: 'replace',
        recommendation: 'Заменить трубу (нет даты монтажа)',
        due_date_iso: refMonthIso,
        due_date: formatMonthRuFromIso(refMonthIso),
        remaining_months: 0,
        calc_mode: CALC_MODE.PERIODIC,
        calc_mode_label: 'По периодичности (не измеряется)',
        effective_rate_text: `${periodMonths} мес. от монтажа`,
        warnings: ['Не указана дата монтажа для неизмеряемой трубы.'],
      }
    }

    const elapsed = monthsBetween(lastInstall.repair_date, refDate)
    const remaining = Math.max(0, Math.floor(periodMonths - elapsed))
    const dueIso = addMonthsIso(lastInstall.repair_date, periodMonths)
    const statusCode: PipeStatusCode = remaining <= 0 ? PIPE_STATUS.REPLACE : PIPE_STATUS.OPERATE
    const isApproaching =
      statusCode === PIPE_STATUS.OPERATE && remaining <= input.thresholds.alert_horizon_months

    return {
      ...makeBaseStatus(input.pipe_id, refDate, nowIso),
      status_code: statusCode,
      approaching_action: isApproaching ? 'replace' : null,
      next_action_code: 'replace',
      recommendation:
        statusCode === PIPE_STATUS.REPLACE
          ? 'Заменить трубу (по периодичности)'
          : 'Продолжить (по периодичности)',
      due_date_iso: dueIso,
      due_date: formatMonthRuFromIso(dueIso),
      remaining_months: remaining,
      calc_mode: CALC_MODE.PERIODIC,
      calc_mode_label: 'По периодичности (не измеряется)',
      effective_rate_text: `${periodMonths} мес. от монтажа`,
      is_approaching: isApproaching,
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
      ...makeBaseStatus(input.pipe_id, refDate, nowIso),
      effective_rate_text: `${input.cascade_rate_mm_year.toFixed(2)} мм/год`,
    }
  }

  const validLatestValues = latest.points.filter((v): v is number => v !== null)
  if (validLatestValues.length === 0) {
    return {
      ...makeBaseStatus(input.pipe_id, refDate, nowIso),
      status_code: PIPE_STATUS.REPLACE,
      next_action_code: 'replace',
      recommendation: 'Заменить трубу (все точки «Нет доступа»)',
      due_date_iso: refMonthIso,
      due_date: formatMonthRuFromIso(refMonthIso),
      remaining_months: 0,
      last_measured_at: latest.measured_at,
      calc_mode_label: 'Нет доступных точек замера',
      effective_rate_text: 'Все точки «Нет доступа»',
      warnings: ['Все контрольные точки последнего замера имеют статус «Нет доступа».'],
    }
  }

  const lastMeasuredMinMm = Number(Math.min(...validLatestValues).toFixed(2))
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
    const sectorFactor = resolvePointFactor(i, pointsCount, angle, input.sectors, pointOverrides)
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

  // Forecast thickness on reference_date for each control point (FR-045, FR-046)
  const monthsSinceLatest = Math.max(0, monthsBetween(latest.measured_at, refDate))
  const projectedPointsDto: ProjectedPointDto[] = []
  const measuredProjected: { pointIndex: number; factVal: number; tNow: number; rateYear: number }[] = []

  for (let i = 1; i <= pointsCount; i += 1) {
    const angle = perPointRates[i - 1]?.angle_deg ?? computePointAngle(i, pointsCount, input.settings)
    const rateYear = perPointRates[i - 1]?.rate_mm_per_year ?? input.cascade_rate_mm_year
    const val = latest.points[i - 1]
    if (val === null || val === undefined) {
      projectedPointsDto.push({
        point_index: i,
        angle_deg: angle,
        fact_mm: null,
        rate_mm_per_year: Number(rateYear.toFixed(2)),
        forecast_mm: null,
      })
      continue
    }
    const tNow = Math.max(0, Number((val - (rateYear / 12) * monthsSinceLatest).toFixed(2)))
    projectedPointsDto.push({
      point_index: i,
      angle_deg: angle,
      fact_mm: Number(val.toFixed(2)),
      rate_mm_per_year: Number(rateYear.toFixed(2)),
      forecast_mm: tNow,
    })
    measuredProjected.push({ pointIndex: i, factVal: val, tNow, rateYear })
  }

  let limitingPoint = measuredProjected[0]
  for (const pt of measuredProjected) {
    if (pt.tNow < limitingPoint.tNow) {
      limitingPoint = pt
    }
  }

  const effectiveMinT = Number(limitingPoint.tNow.toFixed(2))
  const tEmergency = input.thresholds.emergency_thickness_mm
  const tReplace = input.thresholds.replace_thickness_mm
  const tTurn = input.thresholds.turn_thickness_mm
  const alreadyTurned = turnsAfterInstall.length >= 1
  const isEmergency = effectiveMinT <= tEmergency

  // Recommendation priority (FR-7.4 + FR-036)
  let statusCode: PipeStatusCode = PIPE_STATUS.OPERATE
  let recommendation = 'Продолжить эксплуатацию'

  if (effectiveMinT <= tReplace) {
    statusCode = PIPE_STATUS.REPLACE
    recommendation = isEmergency ? 'Аварийная замена трубы' : 'Заменить трубу'
  } else if (effectiveMinT <= tTurn) {
    if (alreadyTurned) {
      statusCode = PIPE_STATUS.REPLACE
      recommendation = 'Заменить трубу (разворот уже выполнялся)'
    } else {
      statusCode = PIPE_STATUS.TURN
      recommendation = 'Перевернуть трубу'
    }
  }

  const nextActionCode: ActionCode =
    statusCode === PIPE_STATUS.REPLACE || alreadyTurned ? 'replace' : 'turn'
  const targetThreshold = nextActionCode === 'turn' ? tTurn : tReplace

  const activeRemaining: number[] = []
  const targetRemaining: number[] = []
  const crossingMonthsFromLatest: number[] = []

  for (const pt of measuredProjected) {
    if (pt.rateYear > 0) {
      const rateMonth = pt.rateYear / 12
      activeRemaining.push(Math.max(0, Math.floor((pt.tNow - tReplace) / rateMonth)))
      targetRemaining.push(Math.max(0, Math.floor((pt.tNow - targetThreshold) / rateMonth)))
      const fromLatest = Math.floor((pt.factVal - targetThreshold) / rateMonth)
      crossingMonthsFromLatest.push(Math.max(0, fromLatest))
    }
  }

  let remainingMonths: number | null = null
  let dueDateIso: string | null = null
  let approachingAction: ActionCode | null = null

  if (statusCode === PIPE_STATUS.REPLACE) {
    remainingMonths = 0
    if (crossingMonthsFromLatest.length > 0) {
      const earliest = addMonthsIso(latest.measured_at, Math.min(...crossingMonthsFromLatest))
      dueDateIso = earliest <= refMonthIso ? earliest : refMonthIso
    } else {
      dueDateIso = addMonthsIso(latest.measured_at, 0)
    }
  } else if (statusCode === PIPE_STATUS.TURN) {
    remainingMonths = activeRemaining.length > 0 ? Math.min(...activeRemaining) : 0
    if (crossingMonthsFromLatest.length > 0) {
      const earliest = addMonthsIso(latest.measured_at, Math.min(...crossingMonthsFromLatest))
      dueDateIso = earliest <= refMonthIso ? earliest : refMonthIso
    } else {
      dueDateIso = refMonthIso
    }
  } else if (activeRemaining.length > 0) {
    remainingMonths = Math.min(...activeRemaining)
    const minTargetMonths = Math.min(...targetRemaining)
    dueDateIso = addMonthsIso(refDate, minTargetMonths)
    if (minTargetMonths <= input.thresholds.alert_horizon_months) {
      approachingAction = nextActionCode
    }
  } else {
    warnings.push('У всех измеренных точек нулевая скорость износа — остаток ресурса не определён.')
  }

  // CR-4 deviation check & FR-037 negative dynamics check against preceding post-install measurement
  let deviations: DeviationCheckResult[] = []
  let hasNegativeDynamics = false
  if (relevantMeasurements.length >= 2) {
    const prev = relevantMeasurements[relevantMeasurements.length - 2]
    deviations = evaluateForecastDeviation(prev, latest, perPointRates, input.settings)
    const turnedBetween = turnsAfterInstall.some(
      (t) =>
        Boolean(t.repair_date) &&
        t.repair_date! > prev.measured_at &&
        t.repair_date! <= latest.measured_at,
    )
    hasNegativeDynamics = detectNegativeDynamics(prev, latest, turnedBetween)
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
    reference_date: refDate,
    status_code: statusCode,
    is_emergency: isEmergency,
    has_negative_dynamics: hasNegativeDynamics,
    approaching_action: approachingAction,
    next_action_code: nextActionCode,
    recommendation,
    due_date: formatMonthRuFromIso(dueDateIso),
    due_date_iso: dueDateIso,
    remaining_months: remainingMonths,
    min_thickness_mm: effectiveMinT,
    limiting_point_index: limitingPoint.pointIndex,
    last_measured_at: latest.measured_at,
    last_measured_min_mm: lastMeasuredMinMm,
    projected_points: projectedPointsDto,
    calc_mode: isHistoricalFinal ? CALC_MODE.HISTORICAL : CALC_MODE.NORMATIVE,
    calc_mode_label: calcModeLabel,
    effective_rate_text: effectiveRateText,
    per_point_rates: perPointRates,
    is_approaching: approachingAction !== null,
    has_deviation: deviations.length > 0,
    deviation_summary: deviationSummary,
    warnings,
    turn_aligned: turnAligned && isHistoricalFinal,
    recalculated_at: nowIso,
  }
}
