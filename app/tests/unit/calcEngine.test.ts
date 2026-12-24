import { describe, expect, it } from 'vitest'
import {
  alignPointIndexAfterTurn,
  computePointAngle,
  evaluateForecastDeviation,
  evaluatePipeStatus,
  getFeatureMultiplier,
  getSectorFactor,
  type CalcPipeInput,
} from '../../src/domain/calcEngine'
import {
  CALC_MODE,
  DEVIATION_DIRECTION,
  PIPE_STATUS,
  REPAIR_TYPE,
  type CriticalityGroupDto,
  type FeatureWearFactorDto,
  type WearSectorProfileDto,
  type WearSettingsDto,
} from '../../src/domain/types'

const K1: CriticalityGroupDto = {
  code: 'К-1',
  description: 'К-1',
  replace_thickness_mm: 5.0,
  turn_thickness_mm: 6.0,
  alert_horizon_months: 6,
  non_measurable_period_months: 60,
}

const DEFAULT_SETTINGS: WearSettingsDto = {
  angular_offset_mode: 'half_step',
  custom_offset_deg: 22.5,
  historical_enabled: true,
  min_consecutive_years: 3,
  anomaly_rate_threshold_mm_year: 15.0,
  deviation_threshold_mm: 1.5,
  deviation_threshold_pct: 30.0,
}

const UNIFORM_SECTORS: WearSectorProfileDto[] = [
  { id: 1, name: 'Верх', start_deg: 315, end_deg: 45, factor: 1.0, sort_order: 1 },
  { id: 2, name: 'Право', start_deg: 45, end_deg: 135, factor: 1.0, sort_order: 2 },
  { id: 3, name: 'Низ', start_deg: 135, end_deg: 225, factor: 1.0, sort_order: 3 },
  { id: 4, name: 'Лево', start_deg: 225, end_deg: 315, factor: 1.0, sort_order: 4 },
]

const SIDE_HEAVY_SECTORS: WearSectorProfileDto[] = [
  { id: 1, name: 'Верх', start_deg: 315, end_deg: 45, factor: 0, sort_order: 1 },
  { id: 2, name: 'Право', start_deg: 45, end_deg: 135, factor: 1.5, sort_order: 2 },
  { id: 3, name: 'Низ', start_deg: 135, end_deg: 225, factor: 0, sort_order: 3 },
  { id: 4, name: 'Лево', start_deg: 225, end_deg: 315, factor: 1.5, sort_order: 4 },
]

const FEATURES_CORNER_14: FeatureWearFactorDto[] = [
  { feature_key: 'is_corner', label: 'Угловая', factor: 1.4 },
  { feature_key: 'is_crossing', label: 'Переезд', factor: 1.0 },
]

function makeInput(overrides: Partial<CalcPipeInput> = {}): CalcPipeInput {
  return {
    pipe_id: 1,
    is_corner: false,
    is_crossing: false,
    is_bandage: false,
    is_angle_marker: false,
    is_measurable: true,
    custom_period_months: null,
    cascade_rate_mm_year: 4.5,
    thresholds: K1,
    settings: DEFAULT_SETTINGS,
    sectors: UNIFORM_SECTORS,
    feature_factors: FEATURES_CORNER_14,
    repairs: [],
    measurements: [],
    reference_date: '2023-06-19',
    ...overrides,
  }
}

describe('calcEngine (FR-7 + CR-1..CR-6)', () => {
  it('CR-1: computes half-step symmetric angles for N=8', () => {
    expect(computePointAngle(1, 8, DEFAULT_SETTINGS)).toBe(22.5)
    expect(computePointAngle(2, 8, DEFAULT_SETTINGS)).toBe(67.5)
    expect(computePointAngle(8, 8, DEFAULT_SETTINGS)).toBe(337.5)
  })

  it('CR-2 & CR-5: resolves wrap-around sector factors and corner multiplier', () => {
    expect(getSectorFactor(22.5, SIDE_HEAVY_SECTORS)).toBe(0)
    expect(getSectorFactor(67.5, SIDE_HEAVY_SECTORS)).toBe(1.5)
    expect(getSectorFactor(337.5, SIDE_HEAVY_SECTORS)).toBe(0)
    expect(getFeatureMultiplier({ is_corner: true, is_crossing: false }, FEATURES_CORNER_14)).toBe(1.4)
  })

  it('A-7: K-1 single measurement 9.0 mm at 4.5 mm/year gives 10 months remaining and due 02.2024/04.2024', () => {
    const res = evaluatePipeStatus(
      makeInput({
        measurements: [
          { id: 1, measured_at: '2023-06-19', points_count: 8, points: [9.0, 10, 10, 10, 10, 10, 10, 10] },
        ],
        reference_date: '2023-06-19',
      }),
    )
    expect(res.status_code).toBe(PIPE_STATUS.OPERATE)
    expect(res.remaining_months).toBe(10)
    expect(res.calc_mode).toBe(CALC_MODE.NORMATIVE)
  })

  it('A-8 / E-17: 5.8 mm recommends turn if never turned, and replace if turned previously', () => {
    const noTurn = evaluatePipeStatus(
      makeInput({
        measurements: [
          { id: 1, measured_at: '2025-08-01', points_count: 8, points: [5.8, 9, 9, 9, 9, 9, 9, 9] },
        ],
        reference_date: '2025-08-01',
      }),
    )
    expect(noTurn.status_code).toBe(PIPE_STATUS.TURN)

    const withTurn = evaluatePipeStatus(
      makeInput({
        repairs: [
          { id: 1, pipe_id: 1, repair_date: '2020-10-01', raw_date_label: 'окт.20 М', repair_type: REPAIR_TYPE.INSTALL, note: '' },
          { id: 2, pipe_id: 1, repair_date: '2023-06-01', raw_date_label: '06.23 Р', repair_type: REPAIR_TYPE.TURN, note: '' },
        ],
        measurements: [
          { id: 1, measured_at: '2025-08-01', points_count: 8, points: [5.8, 9, 9, 9, 9, 9, 9, 9] },
        ],
        reference_date: '2025-08-01',
      }),
    )
    expect(withTurn.status_code).toBe(PIPE_STATUS.REPLACE)
  })

  it('A-9: all points "Нет доступа" triggers replace recommendation', () => {
    const res = evaluatePipeStatus(
      makeInput({
        measurements: [
          { id: 1, measured_at: '2025-08-01', points_count: 8, points: [null, null, null, null, null, null, null, null] },
        ],
        reference_date: '2025-08-01',
      }),
    )
    expect(res.status_code).toBe(PIPE_STATUS.REPLACE)
    expect(res.min_thickness_mm).toBeNull()
  })

  it('A-19 / CR-2 / CR-5: corner pipe + side-heavy sector yields 9.45 mm/year on sides and 0 on top/bottom', () => {
    const res = evaluatePipeStatus(
      makeInput({
        is_corner: true,
        sectors: SIDE_HEAVY_SECTORS,
        measurements: [
          { id: 1, measured_at: '2025-08-01', points_count: 8, points: [10, 9, 9, 10, 10, 9, 9, 10] },
        ],
        reference_date: '2025-08-01',
      }),
    )
    expect(res.per_point_rates[0].rate_mm_per_year).toBe(0) // T.1 = 22.5 deg (top)
    expect(res.per_point_rates[1].rate_mm_per_year).toBeCloseTo(9.45, 2) // T.2 = 67.5 deg (right)
  })

  it('A-23a / CR-6: 3 consecutive calendar years switches to OLS historical regression (~0.90 mm/year)', () => {
    const res = evaluatePipeStatus(
      makeInput({
        measurements: [
          { id: 1, measured_at: '2023-06-15', points_count: 8, points: [12.0, 12, 12, 12, 12, 12, 12, 12] },
          { id: 2, measured_at: '2024-06-15', points_count: 8, points: [11.4, 11.4, 11.4, 11.4, 11.4, 11.4, 11.4, 11.4] },
          { id: 3, measured_at: '2025-06-15', points_count: 8, points: [10.2, 10.2, 10.2, 10.2, 10.2, 10.2, 10.2, 10.2] },
        ],
        reference_date: '2025-06-15',
      }),
    )
    expect(res.calc_mode).toBe(CALC_MODE.HISTORICAL)
    expect(res.per_point_rates[0].rate_mm_per_year).toBeCloseTo(0.9, 1)
  })

  it('A-23c / CR-6: aligns pre-turn measurement by 180 deg (T.1 <-> T.5) for single turn', () => {
    expect(alignPointIndexAfterTurn(1, 8)).toBe(5)
    expect(alignPointIndexAfterTurn(5, 8)).toBe(1)

    const res = evaluatePipeStatus(
      makeInput({
        repairs: [
          { id: 1, pipe_id: 1, repair_date: '2020-01-01', raw_date_label: '2020 М', repair_type: REPAIR_TYPE.INSTALL, note: '' },
          { id: 2, pipe_id: 1, repair_date: '2023-06-01', raw_date_label: '06.23 Р', repair_type: REPAIR_TYPE.TURN, note: '' },
        ],
        measurements: [
          // Pre-turn: T.5 was 12.0 -> aligns to T.1!
          { id: 1, measured_at: '2022-08-01', points_count: 8, points: [10, 10, 10, 10, 12.0, 10, 10, 10] },
          { id: 2, measured_at: '2023-08-01', points_count: 8, points: [11.0, 10, 10, 10, 10, 10, 10, 10] },
          { id: 3, measured_at: '2024-08-01', points_count: 8, points: [10.0, 10, 10, 10, 10, 10, 10, 10] },
          { id: 4, measured_at: '2025-08-01', points_count: 8, points: [9.0, 10, 10, 10, 10, 10, 10, 10] },
        ],
        reference_date: '2025-08-01',
      }),
    )
    expect(res.calc_mode).toBe(CALC_MODE.HISTORICAL)
    expect(res.turn_aligned).toBe(true)
    expect(res.per_point_rates[0].rate_mm_per_year).toBeCloseTo(1.0, 1)
  })

  it('A-23d: skipped calendar year (2022, 2024, 2025) falls back to normative', () => {
    const res = evaluatePipeStatus(
      makeInput({
        measurements: [
          { id: 1, measured_at: '2022-08-01', points_count: 8, points: [12, 12, 12, 12, 12, 12, 12, 12] },
          { id: 2, measured_at: '2024-08-01', points_count: 8, points: [10, 10, 10, 10, 10, 10, 10, 10] },
          { id: 3, measured_at: '2025-08-01', points_count: 8, points: [9, 9, 9, 9, 9, 9, 9, 9] },
        ],
        reference_date: '2025-08-01',
      }),
    )
    expect(res.calc_mode).toBe(CALC_MODE.NORMATIVE)
  })

  it('A-23g: non-measurable pipe always uses periodic rule from installation date', () => {
    const res = evaluatePipeStatus(
      makeInput({
        is_measurable: false,
        repairs: [
          { id: 1, pipe_id: 1, repair_date: '2021-06-01', raw_date_label: '06.21 М', repair_type: REPAIR_TYPE.INSTALL, note: '' },
        ],
        reference_date: '2025-06-01',
      }),
    )
    expect(res.calc_mode).toBe(CALC_MODE.PERIODIC)
    expect(res.due_date).toBe('06.2026')
    expect(res.remaining_months).toBe(12)
  })

  it('A-23h: multiple turns after last install disables historical mode and adds warning', () => {
    const res = evaluatePipeStatus(
      makeInput({
        repairs: [
          { id: 1, pipe_id: 1, repair_date: '2020-01-01', raw_date_label: '2020 М', repair_type: REPAIR_TYPE.INSTALL, note: '' },
          { id: 2, pipe_id: 1, repair_date: '2022-06-01', raw_date_label: '06.22 Р', repair_type: REPAIR_TYPE.TURN, note: '' },
          { id: 3, pipe_id: 1, repair_date: '2024-06-01', raw_date_label: '06.24 Р', repair_type: REPAIR_TYPE.TURN, note: '' },
        ],
        measurements: [
          { id: 1, measured_at: '2022-08-01', points_count: 8, points: [10, 10, 10, 10, 10, 10, 10, 10] },
          { id: 2, measured_at: '2023-08-01', points_count: 8, points: [9, 9, 9, 9, 9, 9, 9, 9] },
          { id: 3, measured_at: '2024-08-01', points_count: 8, points: [8, 8, 8, 8, 8, 8, 8, 8] },
        ],
        reference_date: '2024-08-01',
      }),
    )
    expect(res.calc_mode).toBe(CALC_MODE.NORMATIVE)
    expect(res.warnings.length).toBeGreaterThan(0)
  })

  it('CR-4: detects forecast adequacy deviations (faster wear & higher actual)', () => {
    const devs = evaluateForecastDeviation(
      { id: 1, measured_at: '2024-08-01', points_count: 2, points: [10.0, 10.0] },
      { id: 2, measured_at: '2025-08-01', points_count: 2, points: [6.0, 11.2] },
      [
        { point_index: 1, angle_deg: 90, rate_mm_per_year: 2.0, source: 'normative' },
        { point_index: 2, angle_deg: 270, rate_mm_per_year: 2.0, source: 'normative' },
      ],
      DEFAULT_SETTINGS,
    )
    expect(devs).toHaveLength(2)
    expect(devs[0].direction).toBe(DEVIATION_DIRECTION.FASTER)
    expect(devs[1].direction).toBe(DEVIATION_DIRECTION.HIGHER)
  })
})
