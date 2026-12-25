export type ScreenId = 'matrix' | 'upload' | 'ref-equipment' | 'ref-wear' | 'ref-thresholds' | 'roles'

export type PipeStatusCode = 'replace' | 'turn' | 'operate' | 'nodata'

export interface MockPoint {
  point_index: number
  angle_deg: number
  fact_mm: number | null
  rate_mm_per_year: number
  forecast_mm: number | null
  prev_mm: number | null
  is_manual_edit?: boolean
  edit_reason?: string
}

export interface MockMeasurement {
  id: number
  measured_at: string
  source: 'import' | 'manual'
  points: { point_index: number; angle_deg: number; thickness_mm: number | null; rate_mm_per_year: number; is_manual_edit?: boolean; edit_reason?: string }[]
}

export interface MockPipe {
  id: number
  pipeline: string
  line: string
  picket: string
  label: string
  length_m: number
  latitude: string
  longitude: string
  group_code: 'К-1' | 'К-2' | 'К-3'
  is_corner: boolean
  is_crossing: boolean
  is_bandage: boolean
  is_measurable: boolean
  custom_period_months: number | null
  repairs: string[]
  status_code: PipeStatusCode
  recommendation: string
  is_emergency: boolean
  has_deviation: boolean
  has_negative_dynamics: boolean
  deviation_summary: string
  approaching_action: 'replace' | 'turn' | null
  next_action_code: 'replace' | 'turn' | null
  due_date: string // ММ.ГГГГ or —
  due_date_iso: string | null // YYYY-MM-01
  remaining_months: number | null
  last_measured_at: string | null
  last_measured_min_mm: number | null
  projected_min_mm: number | null
  limiting_point_index: number | null
  limiting_point_rate: number | null
  calc_mode_label: string
  turn_aligned: boolean
  projected_points: MockPoint[]
  measurements: MockMeasurement[]
}

export interface ForecastBucket {
  month_key: string
  label: string
  turn_count: number
  replace_count: number
  overdue_included: number
}

export interface ThresholdGroup {
  code: 'К-1' | 'К-2' | 'К-3'
  description: string
  emergency_thickness_mm: number
  replace_thickness_mm: number
  turn_thickness_mm: number
  alert_horizon_months: number
  non_measurable_period_months: number
}

export interface PipelineWearRate {
  id: number
  name: string
  diameter_mm: number
  custom_rate: number | null
}

export interface SectorItem {
  id: number
  name: string
  start_deg: number
  end_deg: number
  factor: number
}

export interface UploadLogMock {
  id: number
  uploaded_at: string
  file_name: string
  uploaded_by: string
  sheets_processed: number
  sheets_skipped: number
  rows_loaded: number
  rows_skipped: number
  deviations_count: number
  status: 'success' | 'partial'
  measurements_count: number
  created_pipes_count: number
  manual_edits_affected: number
}

export interface SkippedRowMock {
  key: string
  sheet_name: string
  row_number: number
  reason: string
  raw_text: string
}

export interface ChangeCatalogItem {
  id: string
  ref: string
  screen: ScreenId
  screenLabel: string
  kind: 'added' | 'changed' | 'removed'
  title: string
  was: string
  now: string
}

export const TODAY_RU = '25.12.2026'

export const INITIAL_THRESHOLDS: ThresholdGroup[] = [
  {
    code: 'К-1',
    description: 'Высокое давление / участок от ПНС (Ду 1220)',
    emergency_thickness_mm: 4.0,
    replace_thickness_mm: 5.0,
    turn_thickness_mm: 6.0,
    alert_horizon_months: 6,
    non_measurable_period_months: 60,
  },
  {
    code: 'К-2',
    description: 'Среднее давление / магистраль (Ду 1220)',
    emergency_thickness_mm: 3.0,
    replace_thickness_mm: 4.0,
    turn_thickness_mm: 5.0,
    alert_horizon_months: 6,
    non_measurable_period_months: 72,
  },
  {
    code: 'К-3',
    description: 'Низкое давление / карты намыва (Ду 1220)',
    emergency_thickness_mm: 3.0,
    replace_thickness_mm: 4.0,
    turn_thickness_mm: 4.5,
    alert_horizon_months: 6,
    non_measurable_period_months: 84,
  },
]

function buildPoints(
  facts: (number | null)[],
  rates: number[],
  monthsElapsed: number,
  prevs: (number | null)[],
): MockPoint[] {
  const n = facts.length
  const step = 360 / n
  return facts.map((f, i) => {
    const angle = Number(((i * step + step * 0.5) % 360).toFixed(1))
    const r = rates[i] ?? 1.5
    const forecast =
      f === null ? null : Math.max(0, Number((f - (r / 12) * monthsElapsed).toFixed(2)))
    return {
      point_index: i + 1,
      angle_deg: angle,
      fact_mm: f,
      rate_mm_per_year: r,
      forecast_mm: forecast,
      prev_mm: prevs[i] ?? null,
    }
  })
}

export const INITIAL_PIPES: MockPipe[] = [
  {
    id: 101,
    pipeline: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 0 (Стена ПНС)',
    label: '1,0,1',
    length_m: 7.2,
    latitude: '64.64600',
    longitude: '030.74200',
    group_code: 'К-1',
    is_corner: false,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['окт.20 М', '06.23 Р'],
    status_code: 'replace',
    recommendation: 'Заменить трубу (аварийная)',
    is_emergency: true,
    has_deviation: true,
    has_negative_dynamics: false,
    deviation_summary: 'Т.4: Δ −1.9 мм (износ быстрее прогноза)',
    approaching_action: null,
    next_action_code: 'replace',
    due_date: '08.2026',
    due_date_iso: '2026-08-01',
    remaining_months: 0,
    last_measured_at: '2026-06-15',
    last_measured_min_mm: 4.9,
    projected_min_mm: 3.44,
    limiting_point_index: 4,
    limiting_point_rate: 2.78,
    calc_mode_label: 'По истории (4 года)',
    turn_aligned: true,
    projected_points: buildPoints(
      [9.1, 8.9, 7.8, 4.9, 6.4, 7.3, 8.2, 8.8],
      [0.9, 1.1, 1.8, 2.78, 1.6, 1.4, 1.1, 0.9],
      6.3,
      [9.8, 9.7, 9.0, 7.6, 8.0, 8.5, 9.1, 9.6],
    ),
    measurements: [
      {
        id: 1001,
        measured_at: '2026-06-15',
        source: 'import',
        points: [9.1, 8.9, 7.8, 4.9, 6.4, 7.3, 8.2, 8.8].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.9, 1.1, 1.8, 2.78, 1.6, 1.4, 1.1, 0.9][idx],
        })),
      },
      {
        id: 1002,
        measured_at: '2025-06-18',
        source: 'import',
        points: [9.8, 9.7, 9.0, 7.6, 8.0, 8.5, 9.1, 9.6].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.9, 1.1, 1.8, 2.78, 1.6, 1.4, 1.1, 0.9][idx],
        })),
      },
    ],
  },
  {
    id: 102,
    pipeline: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 0 (Стена ПНС)',
    label: '1,0,2',
    length_m: 10.4,
    latitude: '64.64598',
    longitude: '030.74226',
    group_code: 'К-1',
    is_corner: false,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['окт.20 М'],
    status_code: 'turn',
    recommendation: 'Перевернуть трубу',
    is_emergency: false,
    has_deviation: true,
    has_negative_dynamics: true,
    deviation_summary: 'Т.6: последний замер 10.4 мм > пред. 9.1 мм (отриц. динамика)',
    approaching_action: null,
    next_action_code: 'turn',
    due_date: '12.2026',
    due_date_iso: '2026-12-01',
    remaining_months: 3,
    last_measured_at: '2026-10-15',
    last_measured_min_mm: 5.8,
    projected_min_mm: 5.39,
    limiting_point_index: 2,
    limiting_point_rate: 2.1,
    calc_mode_label: 'По нормативу',
    turn_aligned: false,
    projected_points: buildPoints(
      [10.8, 5.8, 8.1, 7.9, 9.6, 10.4, 9.9, 10.4],
      [0.4, 2.1, 2.1, 1.2, 0.4, 2.1, 2.1, 1.2],
      2.3,
      [11.2, 7.8, 9.8, 9.4, 10.1, 9.1, 10.8, 11.0],
    ),
    measurements: [
      {
        id: 1003,
        measured_at: '2026-10-15',
        source: 'import',
        points: [10.8, 5.8, 8.1, 7.9, 9.6, 10.4, 9.9, 10.4].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.4, 2.1, 2.1, 1.2, 0.4, 2.1, 2.1, 1.2][idx],
        })),
      },
    ],
  },
  {
    id: 103,
    pipeline: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 0 (Стена ПНС)',
    label: '1,0,3',
    length_m: 8.4,
    latitude: '64.64580',
    longitude: '030.74228',
    group_code: 'К-1',
    is_corner: true,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['2022 М'],
    status_code: 'operate',
    recommendation: 'Продолжить эксплуатацию',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: 'turn',
    next_action_code: 'turn',
    due_date: '04.2027',
    due_date_iso: '2027-04-01',
    remaining_months: 4,
    last_measured_at: '2026-11-01',
    last_measured_min_mm: 7.2,
    projected_min_mm: 6.72,
    limiting_point_index: 3,
    limiting_point_rate: 3.15,
    calc_mode_label: 'По нормативу (Угловая ×1.4)',
    turn_aligned: false,
    projected_points: buildPoints(
      [12.0, 9.8, 7.2, 7.6, 11.9, 10.2, 7.5, 11.1],
      [0.0, 3.15, 3.15, 1.8, 0.0, 3.15, 3.15, 1.8],
      1.8,
      [12.0, 11.4, 9.9, 9.2, 11.9, 11.5, 10.1, 11.6],
    ),
    measurements: [
      {
        id: 1004,
        measured_at: '2026-11-01',
        source: 'import',
        points: [12.0, 9.8, 7.2, 7.6, 11.9, 10.2, 7.5, 11.1].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.0, 3.15, 3.15, 1.8, 0.0, 3.15, 3.15, 1.8][idx],
        })),
      },
    ],
  },
  {
    id: 104,
    pipeline: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 0 (Стена ПНС)',
    label: '1,0,10',
    length_m: 11.3,
    latitude: '64.64555',
    longitude: '030.74228',
    group_code: 'К-1',
    is_corner: false,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['сент.19 М', '06.23 Р'],
    status_code: 'operate',
    recommendation: 'Продолжить эксплуатацию',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: 'replace',
    next_action_code: 'replace',
    due_date: '05.2027',
    due_date_iso: '2027-05-01',
    remaining_months: 5,
    last_measured_at: '2026-10-20',
    last_measured_min_mm: 6.4,
    projected_min_mm: 5.95,
    limiting_point_index: 3,
    limiting_point_rate: 2.4,
    calc_mode_label: 'По истории (3 года)',
    turn_aligned: true,
    projected_points: buildPoints(
      [10.2, 8.4, 6.4, 7.0, 9.8, 8.9, 7.4, 9.9],
      [0.8, 1.6, 2.4, 1.7, 0.8, 1.4, 1.8, 0.9],
      2.2,
      [11.0, 9.8, 8.6, 8.5, 10.6, 10.1, 9.0, 10.7],
    ),
    measurements: [
      {
        id: 1005,
        measured_at: '2026-10-20',
        source: 'import',
        points: [10.2, 8.4, 6.4, 7.0, 9.8, 8.9, 7.4, 9.9].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.8, 1.6, 2.4, 1.7, 0.8, 1.4, 1.8, 0.9][idx],
        })),
      },
    ],
  },
  {
    id: 105,
    pipeline: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 0 (Стена ПНС)',
    label: 'Бандаж №1',
    length_m: 0.17,
    latitude: '64.64599',
    longitude: '030.74220',
    group_code: 'К-1',
    is_corner: false,
    is_crossing: false,
    is_bandage: true,
    is_measurable: false,
    custom_period_months: null,
    repairs: [],
    status_code: 'nodata',
    recommendation: 'Соединение (без замеров)',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: null,
    next_action_code: null,
    due_date: '—',
    due_date_iso: null,
    remaining_months: null,
    last_measured_at: null,
    last_measured_min_mm: null,
    projected_min_mm: null,
    limiting_point_index: null,
    limiting_point_rate: null,
    calc_mode_label: 'Не рассчитывается',
    turn_aligned: false,
    projected_points: [],
    measurements: [],
  },
  {
    id: 106,
    pipeline: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 0 (Стена ПНС)',
    label: 'Бандаж №2',
    length_m: 0.18,
    latitude: '64.64590',
    longitude: '030.74212',
    group_code: 'К-1',
    is_corner: false,
    is_crossing: false,
    is_bandage: true,
    is_measurable: false,
    custom_period_months: null,
    repairs: [],
    status_code: 'nodata',
    recommendation: 'Соединение (без замеров)',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: null,
    next_action_code: null,
    due_date: '—',
    due_date_iso: null,
    remaining_months: null,
    last_measured_at: null,
    last_measured_min_mm: null,
    projected_min_mm: null,
    limiting_point_index: null,
    limiting_point_rate: null,
    calc_mode_label: 'Не рассчитывается',
    turn_aligned: false,
    projected_points: [],
    measurements: [],
  },
  {
    id: 107,
    pipeline: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 1',
    label: '1,1,1',
    length_m: 11.17,
    latitude: '64.64500',
    longitude: '030.74231',
    group_code: 'К-1',
    is_corner: false,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['сент.19 М', '06.23 Р'],
    status_code: 'replace',
    recommendation: 'Заменить трубу (разворот уже выполнялся)',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: null,
    next_action_code: 'replace',
    due_date: '11.2026',
    due_date_iso: '2026-11-01',
    remaining_months: 0,
    last_measured_at: '2026-10-15',
    last_measured_min_mm: 5.1,
    projected_min_mm: 4.65,
    limiting_point_index: 3,
    limiting_point_rate: 2.3,
    calc_mode_label: 'По истории (3 года)',
    turn_aligned: true,
    projected_points: buildPoints(
      [9.4, 8.9, 5.1, 6.1, 9.0, 8.7, 7.5, 8.8],
      [0.8, 1.2, 2.3, 1.5, 0.9, 1.1, 1.6, 0.9],
      2.3,
      [10.2, 9.9, 7.2, 7.5, 9.8, 9.7, 8.9, 9.6],
    ),
    measurements: [
      {
        id: 1006,
        measured_at: '2026-10-15',
        source: 'import',
        points: [9.4, 8.9, 5.1, 6.1, 9.0, 8.7, 7.5, 8.8].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.8, 1.2, 2.3, 1.5, 0.9, 1.1, 1.6, 0.9][idx],
        })),
      },
    ],
  },
  {
    id: 108,
    pipeline: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 1',
    label: '1,1,2 переезд',
    length_m: 10.6,
    latitude: '64.64483',
    longitude: '030.74233',
    group_code: 'К-1',
    is_corner: false,
    is_crossing: true,
    is_bandage: false,
    is_measurable: false,
    custom_period_months: 60,
    repairs: ['06.22 М'],
    status_code: 'operate',
    recommendation: 'Продолжить (по периодичности)',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: 'replace',
    next_action_code: 'replace',
    due_date: '06.2027',
    due_date_iso: '2027-06-01',
    remaining_months: 6,
    last_measured_at: null,
    last_measured_min_mm: null,
    projected_min_mm: null,
    limiting_point_index: null,
    limiting_point_rate: null,
    calc_mode_label: 'По периодичности (не измеряется)',
    turn_aligned: false,
    projected_points: [],
    measurements: [],
  },
  {
    id: 109,
    pipeline: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 2',
    label: '1,2,1',
    length_m: 11.2,
    latitude: '64.64422',
    longitude: '030.74243',
    group_code: 'К-2',
    is_corner: false,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['2021 М'],
    status_code: 'operate',
    recommendation: 'Продолжить эксплуатацию',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: null,
    next_action_code: 'turn',
    due_date: '09.2028',
    due_date_iso: '2028-09-01',
    remaining_months: 21,
    last_measured_at: '2025-08-19',
    last_measured_min_mm: 9.1,
    projected_min_mm: 7.45,
    limiting_point_index: 3,
    limiting_point_rate: 1.22,
    calc_mode_label: 'По истории (3 года)',
    turn_aligned: false,
    projected_points: buildPoints(
      [10.6, 10.2, 9.1, 9.4, 10.5, 10.1, 9.3, 10.3],
      [0.7, 0.8, 1.22, 1.0, 0.7, 0.8, 1.1, 0.8],
      16.2,
      [11.3, 10.9, 10.0, 10.2, 11.2, 10.8, 10.1, 11.0],
    ),
    measurements: [
      {
        id: 1007,
        measured_at: '2025-08-19',
        source: 'import',
        points: [10.6, 10.2, 9.1, 9.4, 10.5, 10.1, 9.3, 10.3].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.7, 0.8, 1.22, 1.0, 0.7, 0.8, 1.1, 0.8][idx],
        })),
      },
    ],
  },
  {
    id: 110,
    pipeline: 'ПВ 2 распределительный',
    line: 'Линия 1',
    picket: 'ПК 10',
    label: '2,10,4',
    length_m: 11.5,
    latitude: '64.64120',
    longitude: '030.74510',
    group_code: 'К-2',
    is_corner: false,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['2020 М'],
    status_code: 'turn',
    recommendation: 'Перевернуть трубу',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: null,
    next_action_code: 'turn',
    due_date: '12.2026',
    due_date_iso: '2026-12-01',
    remaining_months: 4,
    last_measured_at: '2026-11-10',
    last_measured_min_mm: 4.9,
    projected_min_mm: 4.68,
    limiting_point_index: 3,
    limiting_point_rate: 1.8,
    calc_mode_label: 'По нормативу',
    turn_aligned: false,
    projected_points: buildPoints(
      [8.8, 7.6, 4.9, 5.8, 8.6, 8.1, 5.5, 8.2],
      [0.6, 1.4, 1.8, 1.3, 0.6, 1.3, 1.6, 1.1],
      1.5,
      [9.4, 8.9, 6.7, 7.0, 9.1, 9.2, 7.1, 9.2],
    ),
    measurements: [
      {
        id: 1008,
        measured_at: '2026-11-10',
        source: 'import',
        points: [8.8, 7.6, 4.9, 5.8, 8.6, 8.1, 5.5, 8.2].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.6, 1.4, 1.8, 1.3, 0.6, 1.3, 1.6, 1.1][idx],
        })),
      },
    ],
  },
  {
    id: 111,
    pipeline: 'ПВ 10',
    line: 'Линия 1',
    picket: 'ПК 0',
    label: '10,0,1',
    length_m: 11.4,
    latitude: '64.63910',
    longitude: '030.74900',
    group_code: 'К-2',
    is_corner: false,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['2022 М'],
    status_code: 'operate',
    recommendation: 'Продолжить эксплуатацию',
    is_emergency: false,
    has_deviation: true,
    has_negative_dynamics: true,
    deviation_summary: 'Т.2: последний замер 11.6 мм > пред. 10.9 мм',
    approaching_action: null,
    next_action_code: 'turn',
    due_date: '11.2027',
    due_date_iso: '2027-11-01',
    remaining_months: 11,
    last_measured_at: '2025-09-10',
    last_measured_min_mm: 8.6,
    projected_min_mm: 6.95,
    limiting_point_index: 3,
    limiting_point_rate: 1.28,
    calc_mode_label: 'По нормативу',
    turn_aligned: false,
    projected_points: buildPoints(
      [11.2, 11.6, 8.6, 9.0, 11.0, 10.8, 8.9, 10.9],
      [0.6, 1.1, 1.28, 1.0, 0.6, 0.9, 1.2, 0.8],
      15.5,
      [11.6, 10.9, 9.8, 10.1, 11.4, 11.3, 10.1, 11.5],
    ),
    measurements: [
      {
        id: 1009,
        measured_at: '2025-09-10',
        source: 'import',
        points: [11.2, 11.6, 8.6, 9.0, 11.0, 10.8, 8.9, 10.9].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.6, 1.1, 1.28, 1.0, 0.6, 0.9, 1.2, 0.8][idx],
        })),
      },
    ],
  },
  // Extra pipes distributed across 2027-2028 so clicking chart bars shows real filtered pipes
  {
    id: 112,
    pipeline: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 2',
    label: '1,2,2',
    length_m: 11.0,
    latitude: '64.64405',
    longitude: '030.74243',
    group_code: 'К-1',
    is_corner: false,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['2022 М'],
    status_code: 'operate',
    recommendation: 'Продолжить эксплуатацию',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: 'turn',
    next_action_code: 'turn',
    due_date: '02.2027',
    due_date_iso: '2027-02-01',
    remaining_months: 2,
    last_measured_at: '2026-10-12',
    last_measured_min_mm: 6.7,
    projected_min_mm: 6.32,
    limiting_point_index: 3,
    limiting_point_rate: 1.9,
    calc_mode_label: 'По нормативу',
    turn_aligned: false,
    projected_points: buildPoints(
      [10.2, 8.5, 6.7, 7.4, 10.1, 8.8, 7.6, 9.8],
      [0.6, 1.4, 1.9, 1.4, 0.6, 1.3, 1.6, 1.0],
      2.4,
      [10.8, 9.9, 8.6, 8.8, 10.7, 10.1, 9.2, 10.8],
    ),
    measurements: [
      {
        id: 1010,
        measured_at: '2026-10-12',
        source: 'import',
        points: [10.2, 8.5, 6.7, 7.4, 10.1, 8.8, 7.6, 9.8].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.6, 1.4, 1.9, 1.4, 0.6, 1.3, 1.6, 1.0][idx],
        })),
      },
    ],
  },
  {
    id: 113,
    pipeline: 'ПВ 2 распределительный',
    line: 'Линия 1',
    picket: 'ПК 10',
    label: '2,10,5',
    length_m: 11.2,
    latitude: '64.64105',
    longitude: '030.74525',
    group_code: 'К-2',
    is_corner: false,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['2020 М', '04.24 Р'],
    status_code: 'operate',
    recommendation: 'Продолжить эксплуатацию',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: 'replace',
    next_action_code: 'replace',
    due_date: '04.2027',
    due_date_iso: '2027-04-01',
    remaining_months: 4,
    last_measured_at: '2026-11-10',
    last_measured_min_mm: 4.9,
    projected_min_mm: 4.66,
    limiting_point_index: 3,
    limiting_point_rate: 1.95,
    calc_mode_label: 'По нормативу',
    turn_aligned: false,
    projected_points: buildPoints(
      [9.4, 7.6, 4.9, 6.2, 9.1, 7.8, 6.4, 9.0],
      [0.6, 1.3, 1.95, 1.3, 0.6, 1.2, 1.5, 0.9],
      1.5,
      [10.0, 8.9, 6.8, 7.5, 9.7, 9.0, 7.9, 9.9],
    ),
    measurements: [
      {
        id: 1011,
        measured_at: '2026-11-10',
        source: 'import',
        points: [9.4, 7.6, 4.9, 6.2, 9.1, 7.8, 6.4, 9.0].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.6, 1.3, 1.95, 1.3, 0.6, 1.2, 1.5, 0.9][idx],
        })),
      },
    ],
  },
  {
    id: 114,
    pipeline: 'ПВ 2 распределительный',
    line: 'Линия 1',
    picket: 'ПК 10',
    label: '2,10,6',
    length_m: 10.9,
    latitude: '64.64090',
    longitude: '030.74540',
    group_code: 'К-2',
    is_corner: true,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['2022 М'],
    status_code: 'operate',
    recommendation: 'Продолжить эксплуатацию',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: null,
    next_action_code: 'turn',
    due_date: '08.2027',
    due_date_iso: '2027-08-01',
    remaining_months: 8,
    last_measured_at: '2026-11-10',
    last_measured_min_mm: 6.5,
    projected_min_mm: 6.22,
    limiting_point_index: 3,
    limiting_point_rate: 1.85,
    calc_mode_label: 'По нормативу (Угловая ×1.4)',
    turn_aligned: false,
    projected_points: buildPoints(
      [10.8, 8.6, 6.5, 7.4, 10.4, 8.8, 7.5, 10.1],
      [0.4, 1.4, 1.85, 1.3, 0.4, 1.4, 1.6, 0.9],
      1.8,
      [11.2, 10.0, 8.3, 8.7, 10.8, 10.2, 9.1, 11.0],
    ),
    measurements: [
      {
        id: 1012,
        measured_at: '2026-11-10',
        source: 'import',
        points: [10.8, 8.6, 6.5, 7.4, 10.4, 8.8, 7.5, 10.1].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.4, 1.4, 1.85, 1.3, 0.4, 1.4, 1.6, 0.9][idx],
        })),
      },
    ],
  },
  {
    id: 115,
    pipeline: 'ПВ 10',
    line: 'Линия 1',
    picket: 'ПК 0',
    label: '10,0,2',
    length_m: 11.1,
    latitude: '64.63895',
    longitude: '030.74915',
    group_code: 'К-2',
    is_corner: false,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['2021 М', '05.25 Р'],
    status_code: 'operate',
    recommendation: 'Продолжить эксплуатацию',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: null,
    next_action_code: 'replace',
    due_date: '02.2028',
    due_date_iso: '2028-02-01',
    remaining_months: 14,
    last_measured_at: '2026-09-14',
    last_measured_min_mm: 6.4,
    projected_min_mm: 5.95,
    limiting_point_index: 3,
    limiting_point_rate: 1.65,
    calc_mode_label: 'По нормативу',
    turn_aligned: false,
    projected_points: buildPoints(
      [9.9, 8.2, 6.4, 7.1, 9.8, 8.4, 7.3, 9.6],
      [0.6, 1.2, 1.65, 1.2, 0.6, 1.1, 1.4, 0.8],
      3.3,
      [10.5, 9.4, 8.0, 8.3, 10.4, 9.5, 8.7, 10.4],
    ),
    measurements: [
      {
        id: 1013,
        measured_at: '2026-09-14',
        source: 'import',
        points: [9.9, 8.2, 6.4, 7.1, 9.8, 8.4, 7.3, 9.6].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.6, 1.2, 1.65, 1.2, 0.6, 1.1, 1.4, 0.8][idx],
        })),
      },
    ],
  },
  {
    id: 116,
    pipeline: 'ПВ 10',
    line: 'Линия 1',
    picket: 'ПК 0',
    label: '10,0,3',
    length_m: 11.4,
    latitude: '64.63880',
    longitude: '030.74930',
    group_code: 'К-2',
    is_corner: false,
    is_crossing: false,
    is_bandage: false,
    is_measurable: true,
    custom_period_months: null,
    repairs: ['2023 М'],
    status_code: 'operate',
    recommendation: 'Продолжить эксплуатацию',
    is_emergency: false,
    has_deviation: false,
    has_negative_dynamics: false,
    deviation_summary: '',
    approaching_action: null,
    next_action_code: 'turn',
    due_date: '05.2028',
    due_date_iso: '2028-05-01',
    remaining_months: 17,
    last_measured_at: '2026-09-14',
    last_measured_min_mm: 7.5,
    projected_min_mm: 7.09,
    limiting_point_index: 3,
    limiting_point_rate: 1.45,
    calc_mode_label: 'По нормативу',
    turn_aligned: false,
    projected_points: buildPoints(
      [11.0, 9.1, 7.5, 8.1, 10.8, 9.3, 8.2, 10.7],
      [0.5, 1.1, 1.45, 1.1, 0.5, 1.0, 1.3, 0.7],
      3.3,
      [11.5, 10.2, 8.9, 9.2, 11.3, 10.3, 9.5, 11.4],
    ),
    measurements: [
      {
        id: 1014,
        measured_at: '2026-09-14',
        source: 'import',
        points: [11.0, 9.1, 7.5, 8.1, 10.8, 9.3, 8.2, 10.7].map((v, idx) => ({
          point_index: idx + 1,
          angle_deg: Number((idx * 45 + 22.5).toFixed(1)),
          thickness_mm: v,
          rate_mm_per_year: [0.5, 1.1, 1.45, 1.1, 0.5, 1.0, 1.3, 0.7][idx],
        })),
      },
    ],
  },
]

const RU_MONTHS_FULL = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
]

export function formatMonthFullRu(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number)
  return `${RU_MONTHS_FULL[(m || 1) - 1]} ${y}`
}

export function pipeMatchesForecastMonth(
  pipe: MockPipe,
  monthKey: string,
  action: 'replace' | 'turn' | null,
): boolean {
  if (!pipe.due_date_iso || !pipe.next_action_code) return false
  if (action && pipe.next_action_code !== action) return false
  const pipeYm = pipe.due_date_iso.slice(0, 7)
  if (monthKey === '2026-12') {
    return pipeYm <= '2026-12' // M0 includes overdue pipes
  }
  return pipeYm === monthKey
}

export function buildForecast24m(pipes: MockPipe[]): ForecastBucket[] {
  const startYear = 2026
  const startMonth = 12
  return Array.from({ length: 24 }, (_, idx) => {
    const absM = startYear * 12 + (startMonth - 1) + idx
    const y = Math.floor(absM / 12)
    const m = (absM % 12) + 1
    const mm = String(m).padStart(2, '0')
    const monthKey = `${y}-${mm}`
    const yy = String(y).slice(2)

    let turnCount = 0
    let replaceCount = 0
    let overdueIncluded = 0

    for (const p of pipes) {
      if (p.is_bandage || !p.due_date_iso || !p.next_action_code) continue
      const pYm = p.due_date_iso.slice(0, 7)
      const isMatch = idx === 0 ? pYm <= monthKey : pYm === monthKey
      if (!isMatch) continue
      if (p.next_action_code === 'turn') turnCount += 1
      if (p.next_action_code === 'replace') replaceCount += 1
      if (idx === 0 && pYm < monthKey) overdueIncluded += 1
    }

    return {
      month_key: monthKey,
      label: `${mm}.${yy}`,
      turn_count: turnCount,
      replace_count: replaceCount,
      overdue_included: overdueIncluded,
    }
  })
}

export interface TemplateColumnSpec {
  col: string
  header: string
  required: string
  format: string
  example: string
}

export const TEMPLATE_V2_RULES: string[] = [
  'Лист 1 всегда называется «Инструкция» — его не удалять и не переименовывать; парсер пропускает его штатно.',
  'Начиная с Листа 2 и далее — строго 1 лист = 1 пульповод (имя листа = наименование ПВ, напр. «ПВ 1», «ПВ 2 распределительный»).',
  'Строка 1 на каждом листе данных — фиксированные заголовки A1:K1 + точки Т. 1…Т. N подряд без пропусков.',
  'Объединённые ячейки (Merged Cells) в строках данных строго запрещены; Дата замера указывается в каждой измеряемой строке.',
  'Столбец «Тип объекта» заполняется строго из выпадающего списка: Труба / Угловая / Переезд / Неизмеряемая / Бандаж.',
  'Недоступная точка замера записывается как «Н/Д» (или «Нет доступа»); пустая ячейка в строке с замером запрещена.',
]

export const TEMPLATE_V2_COLUMNS: TemplateColumnSpec[] = [
  { col: 'A', header: 'Линия', required: 'Да', format: 'Целое ≥ 1', example: '1' },
  { col: 'B', header: 'Пикет', required: 'Да', format: 'Число / текст', example: '0 (Стена ПНС)' },
  { col: 'C', header: 'Труба', required: 'Да', format: 'Уникальный код в ПК', example: '1,0,1 или Бандаж №1' },
  { col: 'D', header: 'Тип объекта', required: 'Да', format: 'Список (5 значений)', example: 'Труба / Угловая / Бандаж' },
  { col: 'E', header: 'Группа критичности', required: 'Нет', format: 'Список К-1..К-3', example: 'К-1' },
  { col: 'F', header: 'Длина, м', required: 'Нет', format: 'Число (без «м»)', example: '11.20' },
  { col: 'G', header: 'Дата замера', required: 'Да*', format: 'ДД.ММ.ГГГГ в каждой строке', example: '15.10.2027' },
  { col: 'H', header: 'Широта', required: 'Нет', format: 'Текст (ведущие нули)', example: '64.64600' },
  { col: 'I', header: 'Долгота', required: 'Нет', format: 'Текст (ведущие нули)', example: '030.74200' },
  { col: 'J', header: 'История замен и разворотов', required: 'Нет', format: 'ММ.ГГГГ Код через «;»', example: '10.2020 М; 06.2023 Р' },
  { col: 'K', header: 'Примечание', required: 'Нет', format: 'Свободный текст', example: 'Замер после ревизии' },
  { col: 'L…', header: 'Т. 1 … Т. N (8–44)', required: 'Да*', format: 'Число 0–50 или «Н/Д»', example: '9.10 | 8.90 | Н/Д' },
]

export interface TemplateSampleRow {
  key: string
  line: string
  picket: string
  pipe: string
  obj_type: string
  group: string
  length_m: string
  date: string
  coords: string
  history: string
  t1: string
  t2: string
  t3: string
  t4: string
}

export const TEMPLATE_V2_SAMPLE_ROWS: TemplateSampleRow[] = [
  {
    key: 'r2',
    line: '1',
    picket: '0 (Стена ПНС)',
    pipe: '1,0,1',
    obj_type: 'Труба',
    group: 'К-1',
    length_m: '7.20',
    date: '15.10.2027',
    coords: '64.64600 / 030.74200',
    history: '10.2020 М; 06.2023 Р',
    t1: '9.10',
    t2: '8.90',
    t3: '7.80',
    t4: '6.40',
  },
  {
    key: 'r3',
    line: '1',
    picket: '0 (Стена ПНС)',
    pipe: '1,0,2',
    obj_type: 'Угловая',
    group: 'К-1',
    length_m: '10.40',
    date: '15.10.2027',
    coords: '64.64598 / 030.74226',
    history: '10.2020 М',
    t1: '10.80',
    t2: 'Н/Д',
    t3: '8.10',
    t4: '7.90',
  },
  {
    key: 'r4',
    line: '1',
    picket: '0 (Стена ПНС)',
    pipe: 'Бандаж №1',
    obj_type: 'Бандаж',
    group: '',
    length_m: '0.17',
    date: '',
    coords: '64.64599 / 030.74220',
    history: '',
    t1: '',
    t2: '',
    t3: '',
    t4: '',
  },
]

export const FORECAST_24M: ForecastBucket[] = buildForecast24m(INITIAL_PIPES)

export const INITIAL_PIPELINE_RATES: PipelineWearRate[] = [
  { id: 1, name: 'ПВ 1', diameter_mm: 1220, custom_rate: 5.2 },
  { id: 2, name: 'ПВ 2 распределительный', diameter_mm: 1220, custom_rate: 4.0 },
  { id: 3, name: 'ПВ 3', diameter_mm: 1220, custom_rate: null },
  { id: 4, name: 'ПВ 4', diameter_mm: 1220, custom_rate: 4.8 },
  { id: 10, name: 'ПВ 10', diameter_mm: 1220, custom_rate: null },
  { id: 17, name: 'ПВ 17', diameter_mm: 325, custom_rate: 3.4 },
]

export const INITIAL_SECTORS: SectorItem[] = [
  { id: 1, name: 'Верхний (без контакта)', start_deg: 315, end_deg: 45, factor: 0.2 },
  { id: 2, name: 'Правый верхний (2ч)', start_deg: 45, end_deg: 90, factor: 1.2 },
  { id: 3, name: 'Правый нижний (4ч)', start_deg: 90, end_deg: 150, factor: 1.6 },
  { id: 4, name: 'Дно (слой пульпы, 6ч)', start_deg: 150, end_deg: 210, factor: 0.4 },
  { id: 5, name: 'Левый нижний (8ч)', start_deg: 210, end_deg: 270, factor: 1.6 },
  { id: 6, name: 'Левый верхний (10ч)', start_deg: 270, end_deg: 315, factor: 1.2 },
]

export const INITIAL_UPLOAD_LOGS: UploadLogMock[] = [
  {
    id: 42,
    uploaded_at: '24.12.2026 14:20',
    file_name: 'Пульповод 1.xlsx',
    uploaded_by: 'Иванов Алексей Сергеевич',
    sheets_processed: 1,
    sheets_skipped: 0,
    rows_loaded: 1105,
    rows_skipped: 45,
    deviations_count: 14,
    status: 'partial',
    measurements_count: 912,
    created_pipes_count: 84,
    manual_edits_affected: 2,
  },
  {
    id: 41,
    uploaded_at: '22.12.2026 10:05',
    file_name: 'Шаблон_замеров_ПВ2_2026.xlsx',
    uploaded_by: 'Петров Дмитрий Викторович',
    sheets_processed: 1,
    sheets_skipped: 0,
    rows_loaded: 420,
    rows_skipped: 0,
    deviations_count: 3,
    status: 'success',
    measurements_count: 420,
    created_pipes_count: 12,
    manual_edits_affected: 0,
  },
]

export const MOCK_SKIPPED_ROWS: SkippedRowMock[] = Array.from({ length: 45 }, (_, idx) => ({
  key: `ПВ1:${idx * 17 + 14}`,
  sheet_name: 'ПВ1',
  row_number: idx * 17 + 14,
  reason:
    idx % 3 === 0
      ? 'Служебная строка «трубы отсутствуют»'
      : idx % 3 === 1
        ? 'Отсутствует обозначение трубы'
        : 'Пустой блок замера без даты на начале листа',
  raw_text:
    idx % 3 === 0
      ? 'трубы отсутствуют (демонтаж)'
      : idx % 3 === 1
        ? 'ПК 14 | (пустая ячейка трубы)'
        : `1,${Math.floor(idx / 3) + 1},${(idx % 6) + 1} | дата не задана`,
}))

export const CHANGES_CATALOG: ChangeCatalogItem[] = [
  {
    id: 'FB-01',
    ref: 'п. 1a',
    screen: 'matrix',
    screenLabel: 'Матрица + Толщины',
    kind: 'added',
    title: 'Аварийные трубы на плашке «Требуется замена» + порог в справочнике',
    was: 'На плашке выводилось только общее число труб на замену; аварийный порог отсутствовал.',
    now: 'Добавлен порог «Аварийная, мм» для К-1/К-2/К-3 и счётчик аварийных труб на плашке «Требуется замена».',
  },
  {
    id: 'FB-03',
    ref: 'п. 1c',
    screen: 'matrix',
    screenLabel: 'Матрица состояния',
    kind: 'changed',
    title: 'Плашка «Эксплуатация» вместо «Приближается ≤ 6 мес.»',
    was: 'Отдельная плашка «Приближается ≤ 6 мес.» с зашитым числом 6 без разделения на замену и разворот.',
    now: 'Плашка «Эксплуатация» (всего труб + потребуют замены / разворота в ближайшие X мес. из Горизонта N).',
  },
  {
    id: 'FB-04',
    ref: 'п. 1d',
    screen: 'matrix',
    screenLabel: 'Матрица состояния',
    kind: 'changed',
    title: 'Плашка «Вероятность ошибки замеров» + отрицательная динамика',
    was: 'Только «Отклонения от прогноза» по порогам мм/%.',
    now: 'Общее число по порогам мм/% + отдельный счётчик труб, где последний замер > предыдущего (отрицательная динамика).',
  },
  {
    id: 'FB-05',
    ref: 'п. 1e–1f',
    screen: 'matrix',
    screenLabel: 'Матрица состояния',
    kind: 'added',
    title: 'Плашка «Замеры в текущем году» (и удаление «По истории замеров»)',
    was: 'Была плашка «По истории замеров», охват замерами не отображался.',
    now: 'Показывает % охвата и «X из Y» только по измеряемым трубам (без неизмеряемых и бандажей); «По истории» удалена.',
  },
  {
    id: 'FB-07',
    ref: 'п. 2',
    screen: 'matrix',
    screenLabel: 'Матрица состояния',
    kind: 'added',
    title: 'Сворачиваемая интерактивная диаграмма прогноза на 24 мес.',
    was: 'Диаграмма отсутствовала (была отложена в V1).',
    now: 'Сворачиваемый блок с нативными шрифтами, интерактивной легендой, наведением и кликом по месяцу для фильтрации Матрицы ниже.',
  },
  {
    id: 'FB-08',
    ref: 'п. 3a, 3c, 3d',
    screen: 'matrix',
    screenLabel: 'Матрица состояния',
    kind: 'changed',
    title: 'Упрощение матрицы и естественная числовая нумерация',
    was: 'Столбец «Действия», кнопка «Добавить объект», сортировка по критичности и алфавиту (ПВ 10 раньше ПВ 2).',
    now: 'Убраны столбец «Действия», «Добавить объект» и сортировка по критичности; труба кликабельна, порядок строго ПВ 1 → ПВ 2 → ПВ 10.',
  },
  {
    id: 'FB-09',
    ref: 'п. 3b',
    screen: 'matrix',
    screenLabel: 'Матрица состояния',
    kind: 'changed',
    title: 'Срок ТОиР всегда «ММ.ГГГГ» с наследованием вверх',
    was: 'На верхних уровнях выводилось «Срочно» / «По плану», у просроченных труб — «Просрочено».',
    now: 'Всегда «ММ.ГГГГ» (или «—»); на Пикет/Линию/ПВ наследуется ближайший срок из вложенных труб.',
  },
  {
    id: 'FB-12',
    ref: 'п. 4a–4b',
    screen: 'matrix',
    screenLabel: 'Паспорт трубы',
    kind: 'changed',
    title: 'Профиль на текущую дату по умолчанию и прозрачная мин. толщина',
    was: 'Полярная схема строилась по сырому замеру, а в шапке была прогнозная толщина на дату кэша.',
    now: 'По умолчанию прогноз на сегодня (25.12.2026) с разделением «Прогноз на сегодня (Т.k, V_k)» и «Последний замер».',
  },
  {
    id: 'FB-14',
    ref: 'п. 4c + 5c',
    screen: 'matrix',
    screenLabel: 'Паспорт трубы',
    kind: 'changed',
    title: 'Встроенная вкладка «Атрибуты» и «История замен и разворотов (М / Р)»',
    was: 'Кнопка «Атрибуты» открывала отдельную модалку поверх шторки; блок назывался «История ремонтов».',
    now: 'Атрибуты редактируются прямо на вкладке внутри Паспорта; «История замен и разворотов (М / Р)» снабжена подсказкой.',
  },
  {
    id: 'FB-15',
    ref: 'п. 5a, 5b',
    screen: 'upload',
    screenLabel: 'Загрузка Excel',
    kind: 'changed',
    title: 'Исправлен разбор «Пульповод 1.xlsx», полные пропуски и экспорт',
    was: 'Пропускалось 887 строк, бандажи схлопывались в 1 на пикет, в таблице показывались только 20 пропусков.',
    now: 'Устойчивый парсер, бандажи пронумерованы (Бандаж №1, №2…) и скрыты в Матрице; полная пагинация и выгрузка всех пропущенных строк.',
  },
  {
    id: 'FB-18',
    ref: 'п. 5d + Звонок',
    screen: 'upload',
    screenLabel: 'Загрузка Excel',
    kind: 'added',
    title: 'Строгий шаблон Excel v2 (Лист 1 «Инструкция», Лист 2+ данные) и откат загрузки',
    was: 'Был только эвристический импорт; шаблона и удаления ошибочного файла не было.',
    now: 'Строгий детерминированный шаблон v2 с инструкцией на 1-м листе, предпросмотр шаблона, переключатель строгого/архивного режима и удаление загрузки с данными.',
  },
  {
    id: 'FB-21',
    ref: 'п. 7a',
    screen: 'ref-wear',
    screenLabel: 'Износ и профили',
    kind: 'added',
    title: 'Индивидуальная скорость износа для каждого пульповода',
    was: 'В UI можно было задать только одну глобальную скорость (4,5 мм/год).',
    now: 'Редактируемая таблица по каждому пульповоду (собственная скорость или сброс к глобальной) с авторасчётом мм/мес.',
  },
  {
    id: 'FB-22',
    ref: 'п. 7b + Звонок',
    screen: 'ref-wear',
    screenLabel: 'Износ и профили',
    kind: 'changed',
    title: 'Произвольные угловые секторы + выбор точек для переменного N (8–44)',
    was: 'Только 2 фиксированных поля («Верх/Низ» и «Боковые») и схема на N = 8.',
    now: 'Редактор произвольных секторов (От ° — До °, коэф. k, проверка 0°–360°) + переключатель N (8–44) и клик по точкам на схеме.',
  },
]
