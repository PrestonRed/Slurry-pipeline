export const USER_ROLE = {
  ADMIN: 'admin',
  EDITOR: 'editor',
  VIEWER: 'viewer',
} as const

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE]

export const PIPE_STATUS = {
  REPLACE: 'replace',
  TURN: 'turn',
  OPERATE: 'operate',
  NODATA: 'nodata',
} as const

export type PipeStatusCode = (typeof PIPE_STATUS)[keyof typeof PIPE_STATUS]

export const CALC_MODE = {
  HISTORICAL: 'historical',
  NORMATIVE: 'normative',
  PERIODIC: 'periodic',
  NONE: 'none',
} as const

export type CalcMode = (typeof CALC_MODE)[keyof typeof CALC_MODE]

export const REPAIR_TYPE = {
  INSTALL: 'М',
  TURN: 'Р',
  TURN_HALF: 'Р/П',
  OTHER: 'OTHER',
} as const

export type RepairType = (typeof REPAIR_TYPE)[keyof typeof REPAIR_TYPE]

export const SCOPE_LEVEL = {
  GLOBAL: 'global',
  PIPELINE: 'pipeline',
  LINE: 'line',
  PICKET: 'picket',
  PIPE: 'pipe',
} as const

export type ScopeLevel = (typeof SCOPE_LEVEL)[keyof typeof SCOPE_LEVEL]

export const DEVIATION_DIRECTION = {
  FASTER: 'faster',
  HIGHER: 'higher',
} as const

export type DeviationDirection = (typeof DEVIATION_DIRECTION)[keyof typeof DEVIATION_DIRECTION]

export type ActionCode = 'replace' | 'turn'

export type MatrixFilterKey =
  | 'all'
  | 'replace'
  | 'turn'
  | 'operate'
  | 'error'
  | 'coverage_missing'

export type ExcelImportMode = 'strict_v2' | 'legacy_compat'

export const ERROR_CODE = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  FORBIDDEN_ROLE: 'FORBIDDEN_ROLE',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT_DUPLICATE: 'CONFLICT_DUPLICATE',
  DELETE_HAS_CHILDREN: 'DELETE_HAS_CHILDREN',
  FILE_INVALID: 'FILE_INVALID',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const

export type AppErrorCode = (typeof ERROR_CODE)[keyof typeof ERROR_CODE]

export interface AppErrorDto {
  code: AppErrorCode
  message: string
  details?: Record<string, unknown>
}

export interface UserDto {
  id: number
  login: string
  full_name: string
  role: UserRole
  account_type: 'local' | 'ad_preview'
  is_active: boolean
  is_current: boolean
}

export interface AdGroupMappingDto {
  id: number
  ad_group_dn: string
  role: UserRole
  members_count: number
}

export interface AuthStateDto {
  current_user: UserDto
  users: UserDto[]
  ad_groups: AdGroupMappingDto[]
  db_path: string
}

export interface CriticalityGroupDto {
  code: 'К-1' | 'К-2' | 'К-3'
  description: string
  emergency_thickness_mm: number
  replace_thickness_mm: number
  turn_thickness_mm: number
  alert_horizon_months: number
  non_measurable_period_months: number
}

export interface CriticalityLevelDto {
  code: PipeStatusCode
  name: string
  color_token: string
  sort_order: number
  action_label: string
  margin_upper_bound_mm: number | null
}

export interface WearRateOverrideDto {
  id: number
  scope_level: ScopeLevel
  scope_id: number
  scope_label: string
  rate_mm_per_year: number
}

export interface WearSettingsDto {
  angular_offset_mode: 'half_step' | 'custom'
  custom_offset_deg: number
  historical_enabled: boolean
  min_consecutive_years: number
  anomaly_rate_threshold_mm_year: number
  deviation_threshold_mm: number
  deviation_threshold_pct: number
}

export interface WearSectorProfileDto {
  id: number
  name: string
  start_deg: number
  end_deg: number
  factor: number
  sort_order: number
}

export interface WearSectorPointOverrideDto {
  points_count: number
  point_index: number
  factor: number
}

export interface PipelineBriefDto {
  id: number
  name: string
  diameter_mm: number
}

export interface FeatureWearFactorDto {
  feature_key: string
  label: string
  factor: number
}

export interface WearConfigDto {
  overrides: WearRateOverrideDto[]
  settings: WearSettingsDto
  sectors: WearSectorProfileDto[]
  feature_factors: FeatureWearFactorDto[]
  pipelines: PipelineBriefDto[]
  available_point_counts: number[]
  point_overrides: WearSectorPointOverrideDto[]
}

export interface RepairRecordDto {
  id: number
  pipe_id: number
  repair_date: string | null
  raw_date_label: string
  repair_type: RepairType
  note: string
}

export interface MeasurementPointDto {
  id: number
  measurement_id: number
  point_index: number
  angle_deg: number
  thickness_mm: number | null
  imported_thickness_mm: number | null
  is_manual_edit: boolean
  edit_reason: string | null
  edited_by: string | null
  edited_at: string | null
  deviation_mm: number | null
  deviation_direction: DeviationDirection | null
  rate_mm_per_year: number | null
}

export interface MeasurementDto {
  id: number
  pipe_id: number
  measured_at: string
  points_count: number
  min_thickness_mm: number | null
  source: 'import' | 'manual'
  protect_from_import: boolean
  created_by: string
  created_at: string
  points: MeasurementPointDto[]
}

export interface PerPointRateDto {
  point_index: number
  angle_deg: number
  rate_mm_per_year: number
  source: 'historical' | 'normative'
}

export interface ProjectedPointDto {
  point_index: number
  angle_deg: number
  fact_mm: number | null
  rate_mm_per_year: number | null
  forecast_mm: number | null
}

export interface ProjectedProfileDto {
  reference_date: string
  last_measured_at: string | null
  last_measured_min_mm: number | null
  projected_min_mm: number | null
  limiting_point_index: number | null
  limiting_point_rate: number | null
  points: ProjectedPointDto[]
}

export interface PipeStatusDto {
  pipe_id: number
  reference_date: string
  status_code: PipeStatusCode
  is_emergency: boolean
  has_negative_dynamics: boolean
  approaching_action: ActionCode | null
  next_action_code: ActionCode | null
  recommendation: string
  due_date: string
  due_date_iso: string | null
  remaining_months: number | null
  min_thickness_mm: number | null
  limiting_point_index: number | null
  last_measured_at: string | null
  last_measured_min_mm: number | null
  projected_points: ProjectedPointDto[]
  calc_mode: CalcMode
  calc_mode_label: string
  effective_rate_text: string
  per_point_rates: PerPointRateDto[]
  is_approaching: boolean
  has_deviation: boolean
  deviation_summary: string
  warnings: string[]
  turn_aligned: boolean
  recalculated_at: string
}

export interface PipeSummaryDto {
  id: number
  pipeline_id: number
  pipeline_name: string
  line_id: number
  line_name: string
  picket_id: number
  picket_name: string
  label: string
  length_m: number | null
  latitude: string | null
  longitude: string | null
  group_code: 'К-1' | 'К-2' | 'К-3'
  is_corner: boolean
  is_crossing: boolean
  is_bandage: boolean
  is_angle_marker: boolean
  is_measurable: boolean
  custom_period_months: number | null
  repairs_text: string[]
  status: PipeStatusDto
}

export interface PipePassportDto {
  pipe: PipeSummaryDto
  repairs: RepairRecordDto[]
  measurements: MeasurementDto[]
  thresholds: CriticalityGroupDto
  projected_profile: ProjectedProfileDto
}

export interface MatrixKpiDto {
  total: number
  replace_total: number
  replace_emergency: number
  turn_total: number
  operate_total: number
  operate_approaching_replace: number
  operate_approaching_turn: number
  alert_horizon_label: string
  error_deviation_total: number
  error_negative_dynamics: number
  coverage_measured_this_year: number
  coverage_measurable_total: number
  coverage_pct: number
  hidden_bandages_count: number
}

export interface Forecast24mBucketDto {
  month_key: string
  label: string
  turn_count: number
  replace_count: number
  overdue_included: number
}

export interface MatrixPicketNodeDto {
  id: number
  name: string
  status_code: PipeStatusCode
  min_thickness_mm: number | null
  remaining_months: number | null
  due_date: string
  due_date_iso: string | null
  replace_count: number
  turn_count: number
  pipes: PipeSummaryDto[]
}

export interface MatrixLineNodeDto {
  id: number
  name: string
  status_code: PipeStatusCode
  min_thickness_mm: number | null
  remaining_months: number | null
  due_date: string
  due_date_iso: string | null
  replace_count: number
  turn_count: number
  pipes_count: number
  pickets: MatrixPicketNodeDto[]
}

export interface MatrixPipelineNodeDto {
  id: number
  name: string
  diameter_mm: number
  status_code: PipeStatusCode
  min_thickness_mm: number | null
  remaining_months: number | null
  due_date: string
  due_date_iso: string | null
  replace_count: number
  turn_count: number
  pipes_count: number
  lines: MatrixLineNodeDto[]
}

export interface MatrixOverviewDto {
  kpi: MatrixKpiDto
  forecast_24m: Forecast24mBucketDto[]
  pipelines: MatrixPipelineNodeDto[]
}

export interface RegulationPipelineSeedDto {
  id: number
  name: string
  diameter_mm: number
  section_description: string
  default_group_code: 'К-1' | 'К-2' | 'К-3'
}

export interface EquipmentTreeDto {
  pipelines: MatrixPipelineNodeDto[]
  regulation_catalog: RegulationPipelineSeedDto[]
}

export interface UploadSheetReportDto {
  sheet_name: string
  pipeline_name: string | null
  status: 'loaded' | 'partial' | 'skipped' | 'failed'
  rows_total: number
  rows_loaded: number
  rows_skipped: number
  reason: string
}

export interface SkippedRowReportDto {
  sheet_name: string
  row_number: number
  reason: string
  raw_text: string
}

export interface DeviationReportItemDto {
  pipe_id: number
  pipe_label: string
  pipeline_name: string
  point_index: number
  forecast_mm: number
  actual_mm: number
  deviation_mm: number
  direction: DeviationDirection
}

export interface OverwrittenEditReportDto {
  pipe_label: string
  measured_at: string
  point_index: number
  previous_manual_mm: number | null
  imported_mm: number | null
  protected_kept: boolean
}

export interface UploadReportDto {
  id: number
  file_name: string
  uploaded_by: string
  uploaded_at: string
  status: 'success' | 'partial' | 'failed'
  sheets_processed: number
  sheets_skipped: number
  rows_loaded: number
  rows_skipped: number
  deviations_count: number
  overwritten_edits_count: number
  sheets: UploadSheetReportDto[]
  skipped_rows: SkippedRowReportDto[]
  deviations: DeviationReportItemDto[]
  overwritten_edits: OverwrittenEditReportDto[]
}

export interface UploadLogSummaryDto {
  id: number
  file_name: string
  uploaded_by: string
  uploaded_at: string
  status: 'success' | 'partial' | 'failed'
  sheets_processed: number
  sheets_skipped: number
  rows_loaded: number
  rows_skipped: number
  deviations_count: number
  overwritten_edits_count: number
}

export interface DeleteUploadPreviewDto {
  upload_log_id: number
  file_name: string
  measurements_to_delete: number
  pipes_to_delete: number
  pipes_to_recalculate: number
  manual_edits_affected: number
  sample_manual_pipes: string[]
}

export interface DeleteUploadResultDto {
  deleted: boolean
  deleted_measurements: number
  deleted_pipes: number
  recalculated_pipes: number
}
