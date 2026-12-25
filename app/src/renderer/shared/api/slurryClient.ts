import type {
  ActionCode,
  AdGroupMappingDto,
  AppErrorDto,
  AuthStateDto,
  CriticalityGroupDto,
  CriticalityLevelDto,
  DeleteUploadPreviewDto,
  DeleteUploadResultDto,
  EquipmentTreeDto,
  ExcelImportMode,
  FeatureWearFactorDto,
  MatrixFilterKey,
  MatrixOverviewDto,
  PipePassportDto,
  ScopeLevel,
  UploadLogSummaryDto,
  UploadReportDto,
  UserDto,
  UserRole,
  WearConfigDto,
  WearSectorPointOverrideDto,
  WearSectorProfileDto,
  WearSettingsDto,
} from '@domain/types'

interface IpcEnvelope<T> {
  ok: boolean
  data?: T
  error?: AppErrorDto
}

declare global {
  interface Window {
    slurryApi?: {
      invoke: <T = unknown>(channel: string, payload?: unknown) => Promise<IpcEnvelope<T>>
    }
  }
}

export class ClientApiError extends Error {
  public readonly code: string
  public readonly details?: Record<string, unknown>

  constructor(dto: AppErrorDto) {
    super(dto.message)
    this.name = 'ClientApiError'
    this.code = dto.code
    this.details = dto.details
  }
}

async function call<T>(channel: string, payload?: unknown): Promise<T> {
  if (!window.slurryApi) {
    throw new ClientApiError({
      code: 'INTERNAL_ERROR',
      message: 'API Electron недоступен. Запустите приложение через Electron.',
    })
  }
  const res = await window.slurryApi.invoke<T>(channel, payload)
  if (!res.ok) {
    throw new ClientApiError(
      res.error ?? {
        code: 'INTERNAL_ERROR',
        message: 'Неизвестная ошибка при обращении к данным.',
      },
    )
  }
  return res.data as T
}

export const slurryClient = {
  getAuthState: () => call<AuthStateDto>('auth:getState'),
  switchCurrentUser: (user_id: number) =>
    call<{ current_user: UserDto }>('auth:switchCurrentUser', { user_id }),
  createLocalUser: (input: { login: string; full_name: string; role: UserRole }) =>
    call<UserDto>('auth:createLocalUser', input),
  toggleLocalUser: (user_id: number, is_active: boolean) =>
    call<UserDto>('auth:toggleLocalUser', { user_id, is_active }),
  updateAdGroupMapping: (id: number, role: UserRole) =>
    call<AdGroupMappingDto>('auth:updateAdGroupMapping', { id, role }),

  getMatrixOverview: (params?: {
    filter?: MatrixFilterKey
    search?: string
    show_bandages?: boolean
    due_month?: string | null
    due_action?: ActionCode | null
  }) => call<MatrixOverviewDto>('matrix:getOverview', params),

  getPipePassport: (pipe_id: number) => call<PipePassportDto>('pipe:getPassport', { pipe_id }),
  editPoint: (input: {
    measurement_id: number
    point_index: number
    thickness_mm: number | null
    reason: string
  }) => call<PipePassportDto>('pipe:editPoint', input),
  addMeasurement: (input: {
    pipe_id: number
    measured_at: string
    points: (number | null)[]
    protect_from_import: boolean
    reason?: string
  }) => call<PipePassportDto>('pipe:addMeasurement', input),
  deleteMeasurement: (measurement_id: number, reason: string) =>
    call<PipePassportDto>('pipe:deleteMeasurement', { measurement_id, reason }),
  toggleProtectMeasurement: (measurement_id: number, protect_from_import: boolean) =>
    call<PipePassportDto>('pipe:toggleProtectMeasurement', { measurement_id, protect_from_import }),

  getEquipmentTree: () => call<EquipmentTreeDto>('equipment:getTree'),
  createObject: (input: {
    pv_name: string
    line_name: string
    picket_name: string
    pipe_label: string
    group_code: 'К-1' | 'К-2' | 'К-3'
    length_m: number | null
    init_thickness_mm?: number | null
    is_corner: boolean
    is_crossing: boolean
    is_bandage: boolean
    is_measurable: boolean
    initial_repair?: string
  }) => call<{ created_pipe_id: number }>('equipment:createObject', input),
  updatePipe: (input: {
    pipe_id: number
    pv_name: string
    line_name: string
    picket_name: string
    label: string
    group_code: 'К-1' | 'К-2' | 'К-3'
    length_m: number | null
    latitude?: string | null
    longitude?: string | null
    custom_period_months?: number | null
    is_corner: boolean
    is_crossing: boolean
    is_bandage: boolean
    is_measurable: boolean
    add_repair_raw?: string
  }) => call<PipePassportDto>('equipment:updatePipe', input),
  transferPipe: (pipe_id: number, target_picket_id: number) =>
    call<{ moved_pipe_id: number; undo_token: string }>('equipment:transferPipe', {
      pipe_id,
      target_picket_id,
    }),
  movePicket: (picket_id: number, target_line_id: number) =>
    call<{ moved_picket_id: number; pipes_moved: number; undo_token: string }>(
      'equipment:movePicket',
      { picket_id, target_line_id },
    ),
  moveLine: (line_id: number, target_pipeline_id: number) =>
    call<{ moved_line_id: number; pipes_moved: number; undo_token: string }>(
      'equipment:moveLine',
      { line_id, target_pipeline_id },
    ),
  undoMove: (undo_token: string) =>
    call<{ restored: boolean }>('equipment:undoMove', { undo_token }),
  deleteNode: (level: 'pv' | 'line' | 'picket' | 'pipe', id: number, cascade = false) =>
    call<{ deleted: boolean }>('equipment:deleteNode', { level, id, cascade }),

  pickExcelFile: () =>
    call<{
      canceled: boolean
      file_path?: string
      file_name?: string
      file_size_bytes?: number
    }>('import:pickExcelFile'),
  runExcelImport: (input: {
    file_path: string
    overwrite_manual: boolean
    auto_create_pipelines: boolean
    import_mode?: ExcelImportMode
  }) => call<UploadReportDto>('import:runExcelImport', input),
  getUploadLogs: () => call<UploadLogSummaryDto[]>('import:getLogs'),
  getUploadLogDetail: (upload_log_id: number) =>
    call<UploadReportDto | null>('import:getLogDetail', { upload_log_id }),
  previewDeleteUpload: (upload_log_id: number) =>
    call<DeleteUploadPreviewDto>('import:previewDeleteUpload', { upload_log_id }),
  deleteUpload: (upload_log_id: number) =>
    call<DeleteUploadResultDto>('import:deleteUpload', { upload_log_id }),
  exportSkippedRows: (upload_log_id: number, format: 'xlsx' | 'csv') =>
    call<{ canceled: boolean; saved_path?: string; rows_exported?: number }>(
      'import:exportSkippedRows',
      { upload_log_id, format },
    ),
  downloadTemplate: () =>
    call<{ canceled: boolean; saved_path?: string }>('import:downloadTemplate'),

  getWearConfig: () => call<WearConfigDto>('dict:getWearConfig'),
  saveWearConfig: (input: {
    overrides: { scope_level: ScopeLevel; scope_id: number; rate_mm_per_year: number | null }[]
    settings: WearSettingsDto
    sectors: Omit<WearSectorProfileDto, 'id'>[]
    feature_factors: FeatureWearFactorDto[]
    point_overrides?: WearSectorPointOverrideDto[]
  }) => call<{ recalculated_pipes: number }>('dict:saveWearConfig', input),

  getThresholds: () =>
    call<{ groups: CriticalityGroupDto[]; levels: CriticalityLevelDto[] }>('dict:getThresholds'),
  saveThresholds: (input: { groups: CriticalityGroupDto[]; levels: CriticalityLevelDto[] }) =>
    call<{ recalculated_pipes: number }>('dict:saveThresholds', input),
}
