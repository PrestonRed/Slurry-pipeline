import fs from 'node:fs'
import path from 'node:path'
import { evaluateForecastDeviation } from '../../src/domain/calcEngine'
import { FileInvalidError } from '../../src/domain/errors'
import { parseExcelBuffer } from '../../src/domain/excelParser'
import type {
  DeviationReportItemDto,
  OverwrittenEditReportDto,
  SkippedRowReportDto,
  UploadLogSummaryDto,
  UploadReportDto,
  UploadSheetReportDto,
} from '../../src/domain/types'
import type { AccessDao } from '../dao/accessDao'
import type { PortableDatabase } from '../dao/database'
import type { DictionaryDao } from '../dao/dictionaryDao'
import type { EquipmentDao } from '../dao/equipmentDao'
import type { MeasurementDao } from '../dao/measurementDao'
import type { RbacGuard } from './rbacGuard'
import type { RecalculationService } from './recalculationService'

export class ExcelImportService {
  constructor(
    private readonly db: PortableDatabase,
    private readonly equipmentDao: EquipmentDao,
    private readonly measurementDao: MeasurementDao,
    private readonly dictionaryDao: DictionaryDao,
    private readonly accessDao: AccessDao,
    private readonly rbac: RbacGuard,
    private readonly recalc: RecalculationService,
  ) {}

  public async importFromPath(input: {
    file_path: string
    overwrite_manual: boolean
    auto_create_pipelines: boolean
  }): Promise<UploadReportDto> {
    if (!fs.existsSync(input.file_path)) {
      throw new FileInvalidError('Файл не найден по указанному пути.')
    }
    const bytes = new Uint8Array(fs.readFileSync(input.file_path))
    return this.importFromBuffer({
      buffer: bytes,
      file_name: path.basename(input.file_path),
      overwrite_manual: input.overwrite_manual,
      auto_create_pipelines: input.auto_create_pipelines,
    })
  }

  public async importFromBuffer(input: {
    buffer: Uint8Array
    file_name: string
    overwrite_manual: boolean
    auto_create_pipelines: boolean
  }): Promise<UploadReportDto> {
    const actor = this.rbac.requireEditor()
    const parsed = await parseExcelBuffer(input.buffer, input.file_name)
    const settings = this.dictionaryDao.getWearSettings()

    const sheetReports: UploadSheetReportDto[] = []
    const skippedRows: SkippedRowReportDto[] = []
    const deviations: DeviationReportItemDto[] = []
    const overwrittenEdits: OverwrittenEditReportDto[] = []

    let sheetsProcessed = 0
    let sheetsSkipped = 0
    let totalRowsLoaded = 0
    let totalRowsSkipped = 0

    for (const sheet of parsed.sheets) {
      if (sheet.status === 'skipped') {
        sheetsSkipped += 1
        sheetReports.push({
          sheet_name: sheet.sheet_name,
          pipeline_name: null,
          status: 'skipped',
          rows_total: sheet.rows_total,
          rows_loaded: 0,
          rows_skipped: 0,
          reason: sheet.reason,
        })
        continue
      }

      let pipeline = this.equipmentDao.findPipelineByNormalizedName(sheet.normalized_pipeline_name)
      if (!pipeline) {
        if (!input.auto_create_pipelines) {
          sheetsSkipped += 1
          sheetReports.push({
            sheet_name: sheet.sheet_name,
            pipeline_name: null,
            status: 'skipped',
            rows_total: sheet.rows_total,
            rows_loaded: 0,
            rows_skipped: sheet.rows_total,
            reason: 'Неизвестный пульповод (автосоздание отключено)',
          })
          continue
        }
        pipeline = this.equipmentDao.ensurePipeline(sheet.sheet_name, true)
      }

      // Sheet-atomic transaction (FR-6.5)
      try {
        const affectedPipeIds = new Set<number>()
        this.db.transaction(() => {
          for (const row of sheet.rows) {
            const line = this.equipmentDao.ensureLine(pipeline!.id, row.line_name)
            const picket = this.equipmentDao.ensurePicket(line.id, row.picket_name)
            let pipe = this.equipmentDao.findPipeInPicket(picket.id, row.label)
            if (!pipe) {
              pipe = this.equipmentDao.createPipe({
                picket_id: picket.id,
                label: row.label,
                length_m: row.length_m,
                latitude: row.latitude,
                longitude: row.longitude,
                group_code: pipeline!.default_group_code,
                is_corner: row.is_corner,
                is_crossing: row.is_crossing,
                is_bandage: row.is_bandage,
                is_angle_marker: row.is_angle_marker,
                is_measurable: row.is_measurable,
                raw_attributes_json: JSON.stringify({
                  suffix: row.raw_suffix,
                  warnings: row.warnings,
                }),
              })
            }

            for (const rep of row.repairs) {
              this.measurementDao.addRepairIfMissing({ pipe_id: pipe.id, ...rep })
            }

            if (row.measured_at && row.points.length > 0) {
              const existingM = this.measurementDao.findMeasurementByPipeAndDate(
                pipe.id,
                row.measured_at,
              )
              if (existingM && (existingM.protect_from_import || !input.overwrite_manual)) {
                overwrittenEdits.push({
                  pipe_label: pipe.label,
                  measured_at: row.measured_at,
                  point_index: 1,
                  previous_manual_mm: null,
                  imported_mm: row.points[0] ?? null,
                  protected_kept: true,
                })
              } else {
                const { overwritten_manual_points } = this.measurementDao.upsertMeasurement({
                  pipe_id: pipe.id,
                  measured_at: row.measured_at,
                  points: row.points,
                  source: 'import',
                  created_by: actor.login,
                })
                for (const ov of overwritten_manual_points) {
                  overwrittenEdits.push({
                    pipe_label: pipe.label,
                    measured_at: row.measured_at,
                    point_index: ov.point_index,
                    previous_manual_mm: ov.prev,
                    imported_mm: ov.next,
                    protected_kept: false,
                  })
                }
              }
            }

            affectedPipeIds.add(pipe.id)
          }

          // Recalculate affected pipes & collect CR-4 deviations
          for (const pipeId of affectedPipeIds) {
            const pipeEntity = this.equipmentDao.getPipeById(pipeId)
            if (!pipeEntity) continue
            const status = this.recalc.recalculatePipeEntity(pipeEntity)
            const ms = this.measurementDao
              .listMeasurementsByPipe(pipeId, settings, status.per_point_rates)
              .toSorted((a, b) => a.measured_at.localeCompare(b.measured_at))

            if (ms.length >= 2) {
              const prev = ms[ms.length - 2]
              const latest = ms[ms.length - 1]
              const devItems = evaluateForecastDeviation(
                {
                  id: prev.id,
                  measured_at: prev.measured_at,
                  points_count: prev.points_count,
                  points: prev.points.map((p) => p.thickness_mm),
                },
                {
                  id: latest.id,
                  measured_at: latest.measured_at,
                  points_count: latest.points_count,
                  points: latest.points.map((p) => p.thickness_mm),
                },
                status.per_point_rates,
                settings,
              )
              for (const d of devItems) {
                deviations.push({
                  pipe_id: pipeEntity.id,
                  pipe_label: pipeEntity.label,
                  pipeline_name: pipeEntity.pipeline_name,
                  ...d,
                })
              }
            }
          }
        })

        sheetsProcessed += 1
        totalRowsLoaded += sheet.rows.length
        totalRowsSkipped += sheet.skipped_rows.length
        for (const sr of sheet.skipped_rows) {
          skippedRows.push({ sheet_name: sheet.sheet_name, ...sr })
        }
        sheetReports.push({
          sheet_name: sheet.sheet_name,
          pipeline_name: pipeline.name,
          status: sheet.skipped_rows.length > 0 ? 'partial' : 'loaded',
          rows_total: sheet.rows_total,
          rows_loaded: sheet.rows.length,
          rows_skipped: sheet.skipped_rows.length,
          reason: sheet.reason,
        })
      } catch (err) {
        sheetsSkipped += 1
        sheetReports.push({
          sheet_name: sheet.sheet_name,
          pipeline_name: pipeline.name,
          status: 'failed',
          rows_total: sheet.rows_total,
          rows_loaded: 0,
          rows_skipped: sheet.rows_total,
          reason: `Ошибка обработки листа: ${err instanceof Error ? err.message : String(err)}`,
        })
      }
    }

    const overallStatus: 'success' | 'partial' | 'failed' =
      sheetsProcessed === 0
        ? 'failed'
        : totalRowsSkipped > 0 || sheetsSkipped > 0
          ? 'partial'
          : 'success'

    const reportBody: Omit<UploadReportDto, 'id'> = {
      file_name: input.file_name,
      uploaded_by: actor.full_name,
      uploaded_at: new Date().toISOString(),
      status: overallStatus,
      sheets_processed: sheetsProcessed,
      sheets_skipped: sheetsSkipped,
      rows_loaded: totalRowsLoaded,
      rows_skipped: totalRowsSkipped,
      deviations_count: deviations.length,
      overwritten_edits_count: overwrittenEdits.filter((e) => !e.protected_kept).length,
      sheets: sheetReports,
      skipped_rows: skippedRows,
      deviations,
      overwritten_edits: overwrittenEdits,
    }

    const logId = this.measurementDao.insertUploadLog(reportBody)
    this.accessDao.insertAudit({
      actor_login: actor.login,
      action_type: 'excel_import',
      entity_type: 'upload_log',
      entity_id: String(logId),
      after_json: {
        file_name: input.file_name,
        rows_loaded: totalRowsLoaded,
        deviations: deviations.length,
      },
    })

    return { id: logId, ...reportBody }
  }

  public listLogs(): UploadLogSummaryDto[] {
    return this.measurementDao.listUploadLogs()
  }

  public getLogDetail(uploadLogId: number): UploadReportDto | null {
    return this.measurementDao.getUploadLogDetail(uploadLogId)
  }
}
