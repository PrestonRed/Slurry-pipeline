import { dialog, ipcMain, type BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { serializeAppError, ValidationError } from '../../../src/domain/errors'
import type { AccessService } from '../../services/accessService'
import type { DictionaryService } from '../../services/dictionaryService'
import type { EquipmentService } from '../../services/equipmentService'
import type { ExcelImportService } from '../../services/excelImportService'
import type { MeasurementService } from '../../services/measurementService'
import { logger } from '../logger'

export interface ServiceContainer {
  access: AccessService
  equipment: EquipmentService
  measurement: MeasurementService
  dictionary: DictionaryService
  excelImport: ExcelImportService
}

export interface IpcEnvelope<T> {
  ok: boolean
  data?: T
  error?: ReturnType<typeof serializeAppError>
}

function handle<TInput, TResult>(
  channel: string,
  schema: z.ZodType<TInput> | null,
  fn: (input: TInput) => TResult | Promise<TResult>,
): void {
  ipcMain.handle(channel, async (_event, rawPayload: unknown): Promise<IpcEnvelope<TResult>> => {
    try {
      let parsed: TInput
      if (schema) {
        const check = schema.safeParse(rawPayload)
        if (!check.success) {
          throw new ValidationError('Некорректные входные параметры запроса.', {
            issues: check.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
          })
        }
        parsed = check.data
      } else {
        parsed = undefined as TInput
      }
      const data = await fn(parsed)
      return { ok: true, data }
    } catch (err) {
      const dto = serializeAppError(err)
      logger.warn(`IPC error on ${channel}`, { code: dto.code, message: dto.message })
      return { ok: false, error: dto }
    }
  })
}

const roleSchema = z.enum(['admin', 'editor', 'viewer'])
const groupSchema = z.enum(['К-1', 'К-2', 'К-3'])

export function registerIpcHandlers(
  services: ServiceContainer,
  getWindow: () => BrowserWindow | null,
): void {
  // Auth / Access
  handle('auth:getState', null, () => services.access.getState())
  handle('auth:switchCurrentUser', z.object({ user_id: z.number().int().positive() }), (p) =>
    services.access.switchCurrentUser(p.user_id),
  )
  handle(
    'auth:createLocalUser',
    z.object({
      login: z.string().min(1).max(80),
      full_name: z.string().min(1).max(160),
      role: roleSchema,
    }),
    (p) => services.access.createLocalUser(p),
  )
  handle(
    'auth:toggleLocalUser',
    z.object({ user_id: z.number().int().positive(), is_active: z.boolean() }),
    (p) => services.access.toggleLocalUser(p.user_id, p.is_active),
  )
  handle(
    'auth:updateAdGroupMapping',
    z.object({ id: z.number().int().positive(), role: roleSchema }),
    (p) => services.access.updateAdGroupMapping(p.id, p.role),
  )

  // Matrix & Pipe Passport
  handle(
    'matrix:getOverview',
    z
      .object({
        filter: z
          .enum(['all', 'replace', 'turn', 'operate', 'error', 'coverage_missing'])
          .optional(),
        search: z.string().max(120).optional(),
        show_bandages: z.boolean().optional(),
        due_month: z.string().regex(/^\d{4}-\d{2}$/).nullable().optional(),
        due_action: z.enum(['replace', 'turn']).nullable().optional(),
      })
      .optional(),
    (p) => services.equipment.getMatrixOverview(p),
  )

  handle('pipe:getPassport', z.object({ pipe_id: z.number().int().positive() }), (p) =>
    services.measurement.getPipePassport(p.pipe_id),
  )

  handle(
    'pipe:editPoint',
    z.object({
      measurement_id: z.number().int().positive(),
      point_index: z.number().int().min(1).max(44),
      thickness_mm: z.number().min(0).max(100).nullable(),
      reason: z.string().min(1).max(500),
    }),
    (p) => services.measurement.editPoint(p),
  )

  handle(
    'pipe:addMeasurement',
    z.object({
      pipe_id: z.number().int().positive(),
      measured_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      points: z.array(z.number().min(0).max(100).nullable()).min(1).max(44),
      protect_from_import: z.boolean(),
      reason: z.string().max(500).optional(),
    }),
    (p) => services.measurement.addManualMeasurement(p),
  )

  handle(
    'pipe:deleteMeasurement',
    z.object({
      measurement_id: z.number().int().positive(),
      reason: z.string().min(1).max(500),
    }),
    (p) => services.measurement.deleteMeasurement(p.measurement_id, p.reason),
  )

  handle(
    'pipe:toggleProtectMeasurement',
    z.object({
      measurement_id: z.number().int().positive(),
      protect_from_import: z.boolean(),
    }),
    (p) => services.measurement.toggleProtectMeasurement(p.measurement_id, p.protect_from_import),
  )

  // Equipment CRUD & Drag-and-Drop
  handle('equipment:getTree', null, () => services.equipment.getEquipmentTree())

  handle(
    'equipment:createObject',
    z.object({
      pv_name: z.string().min(1).max(120),
      line_name: z.string().min(1).max(120),
      picket_name: z.string().min(1).max(120),
      pipe_label: z.string().min(1).max(120),
      group_code: groupSchema,
      length_m: z.number().min(0).max(1000).nullable(),
      init_thickness_mm: z.number().min(0).max(100).nullable().optional(),
      is_corner: z.boolean(),
      is_crossing: z.boolean(),
      is_bandage: z.boolean(),
      is_measurable: z.boolean(),
      initial_repair: z.string().max(120).optional(),
    }),
    (p) => services.equipment.createObject(p),
  )

  handle(
    'equipment:updatePipe',
    z.object({
      pipe_id: z.number().int().positive(),
      pv_name: z.string().min(1).max(120),
      line_name: z.string().min(1).max(120),
      picket_name: z.string().min(1).max(120),
      label: z.string().min(1).max(120),
      group_code: groupSchema,
      length_m: z.number().min(0).max(1000).nullable(),
      latitude: z.string().max(40).nullable().optional(),
      longitude: z.string().max(40).nullable().optional(),
      custom_period_months: z.number().int().min(1).max(360).nullable().optional(),
      is_corner: z.boolean(),
      is_crossing: z.boolean(),
      is_bandage: z.boolean(),
      is_measurable: z.boolean(),
      add_repair_raw: z.string().max(120).optional(),
    }),
    (p) => {
      const updated = services.equipment.updatePipe(p)
      return services.measurement.getPipePassport(updated.id)
    },
  )

  handle(
    'equipment:transferPipe',
    z.object({
      pipe_id: z.number().int().positive(),
      target_picket_id: z.number().int().positive(),
    }),
    (p) => services.equipment.transferPipe(p.pipe_id, p.target_picket_id),
  )

  handle(
    'equipment:movePicket',
    z.object({
      picket_id: z.number().int().positive(),
      target_line_id: z.number().int().positive(),
    }),
    (p) => services.equipment.movePicket(p.picket_id, p.target_line_id),
  )

  handle(
    'equipment:moveLine',
    z.object({
      line_id: z.number().int().positive(),
      target_pipeline_id: z.number().int().positive(),
    }),
    (p) => services.equipment.moveLine(p.line_id, p.target_pipeline_id),
  )

  handle('equipment:undoMove', z.object({ undo_token: z.string().min(1) }), (p) =>
    services.equipment.undoMove(p.undo_token),
  )

  handle(
    'equipment:deleteNode',
    z.object({
      level: z.enum(['pv', 'line', 'picket', 'pipe']),
      id: z.number().int().positive(),
      cascade: z.boolean().optional(),
    }),
    (p) => services.equipment.deleteNode(p.level, p.id, Boolean(p.cascade)),
  )

  // Excel Import
  handle('import:pickExcelFile', null, async () => {
    const win = getWindow()
    const dialogOpts: Electron.OpenDialogOptions = {
      title: 'Выберите файл замеров Excel (.xlsx)',
      properties: ['openFile'],
      filters: [{ name: 'Excel (.xlsx)', extensions: ['xlsx'] }],
    }
    const res = win
      ? await dialog.showOpenDialog(win, dialogOpts)
      : await dialog.showOpenDialog(dialogOpts)
    if (res.canceled || res.filePaths.length === 0) {
      return { canceled: true }
    }
    const filePath = res.filePaths[0]
    const stat = fs.statSync(filePath)
    return {
      canceled: false,
      file_path: filePath,
      file_name: path.basename(filePath),
      file_size_bytes: stat.size,
    }
  })

  handle(
    'import:runExcelImport',
    z.object({
      file_path: z.string().min(1),
      overwrite_manual: z.boolean(),
      auto_create_pipelines: z.boolean(),
      import_mode: z.enum(['strict_v2', 'legacy_compat']).optional(),
    }),
    (p) => services.excelImport.importFromPath(p),
  )

  handle('import:getLogs', null, () => services.excelImport.listLogs())
  handle('import:getLogDetail', z.object({ upload_log_id: z.number().int().positive() }), (p) =>
    services.excelImport.getLogDetail(p.upload_log_id),
  )

  handle(
    'import:previewDeleteUpload',
    z.object({ upload_log_id: z.number().int().positive() }),
    (p) => services.excelImport.previewDeleteUpload(p.upload_log_id),
  )

  handle('import:deleteUpload', z.object({ upload_log_id: z.number().int().positive() }), (p) =>
    services.excelImport.deleteUpload(p.upload_log_id),
  )

  handle(
    'import:exportSkippedRows',
    z.object({
      upload_log_id: z.number().int().positive(),
      format: z.enum(['xlsx', 'csv']),
    }),
    async (p) => {
      const detail = services.excelImport.getLogDetail(p.upload_log_id)
      const baseName = detail ? path.parse(detail.file_name).name : `import_${p.upload_log_id}`
      const win = getWindow()
      const opts: Electron.SaveDialogOptions = {
        title: 'Сохранить пропущенные строки',
        defaultPath: `${baseName}_пропуски.${p.format}`,
        filters:
          p.format === 'xlsx'
            ? [{ name: 'Excel (.xlsx)', extensions: ['xlsx'] }]
            : [{ name: 'CSV (.csv)', extensions: ['csv'] }],
      }
      const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
      if (res.canceled || !res.filePath) {
        return { canceled: true }
      }
      const exported = await services.excelImport.exportSkippedRowsToPath(
        p.upload_log_id,
        p.format,
        res.filePath,
      )
      return {
        canceled: false,
        saved_path: res.filePath,
        rows_exported: exported.rows_exported,
      }
    },
  )

  handle('import:downloadTemplate', null, async () => {
    const win = getWindow()
    const opts: Electron.SaveDialogOptions = {
      title: 'Сохранить шаблон Excel для замеров (v2)',
      defaultPath: 'Шаблон_замеров_пульповодов_v2.xlsx',
      filters: [{ name: 'Excel (.xlsx)', extensions: ['xlsx'] }],
    }
    const res = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
    if (res.canceled || !res.filePath) {
      return { canceled: true }
    }
    await services.excelImport.writeTemplateToPath(res.filePath)
    return { canceled: false, saved_path: res.filePath }
  })

  // Dictionaries
  handle('dict:getWearConfig', null, () => services.dictionary.getWearConfig())
  handle(
    'dict:saveWearConfig',
    z.object({
      overrides: z.array(
        z.object({
          scope_level: z.enum(['global', 'pipeline', 'line', 'picket', 'pipe']),
          scope_id: z.number().int().min(0),
          rate_mm_per_year: z.number().min(0).max(100).nullable(),
        }),
      ),
      settings: z.object({
        angular_offset_mode: z.enum(['half_step', 'custom']),
        custom_offset_deg: z.number().min(0).max(360),
        historical_enabled: z.boolean(),
        min_consecutive_years: z.number().int().min(2).max(20),
        anomaly_rate_threshold_mm_year: z.number().min(1).max(100),
        deviation_threshold_mm: z.number().min(0.1).max(50),
        deviation_threshold_pct: z.number().min(1).max(200),
      }),
      sectors: z.array(
        z.object({
          name: z.string().min(1).max(120),
          start_deg: z.number().min(0).max(360),
          end_deg: z.number().min(0).max(360),
          factor: z.number().min(0).max(20),
          sort_order: z.number().int().min(0),
        }),
      ),
      feature_factors: z.array(
        z.object({
          feature_key: z.string().min(1).max(60),
          label: z.string().min(1).max(120),
          factor: z.number().min(0).max(20),
        }),
      ),
      point_overrides: z
        .array(
          z.object({
            points_count: z.number().int().min(8).max(44),
            point_index: z.number().int().min(1).max(44),
            factor: z.number().min(0).max(10),
          }),
        )
        .optional(),
    }),
    (p) => services.dictionary.saveWearConfig(p),
  )

  handle('dict:getThresholds', null, () => services.dictionary.getThresholds())
  handle(
    'dict:saveThresholds',
    z.object({
      groups: z.array(
        z.object({
          code: groupSchema,
          description: z.string().max(240),
          emergency_thickness_mm: z.number().min(0).max(50),
          replace_thickness_mm: z.number().min(0).max(50),
          turn_thickness_mm: z.number().min(0).max(50),
          alert_horizon_months: z.number().int().min(1).max(120),
          non_measurable_period_months: z.number().int().min(1).max(360),
        }),
      ),
      levels: z.array(
        z.object({
          code: z.enum(['replace', 'turn', 'operate', 'nodata']),
          name: z.string().min(1).max(120),
          color_token: z.string().min(1).max(40),
          sort_order: z.number().int().min(1).max(20),
          action_label: z.string().min(1).max(120),
          margin_upper_bound_mm: z.number().nullable(),
        }),
      ),
    }),
    (p) => services.dictionary.saveThresholds(p),
  )
}
