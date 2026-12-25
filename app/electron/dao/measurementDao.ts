import { computePointAngle } from '../../src/domain/calcEngine'
import type {
  ActionCode,
  DeleteUploadPreviewDto,
  DeviationDirection,
  MeasurementDto,
  PerPointRateDto,
  PipeStatusCode,
  PipeStatusDto,
  ProjectedPointDto,
  RepairRecordDto,
  RepairType,
  UploadLogSummaryDto,
  UploadReportDto,
  WearSettingsDto,
} from '../../src/domain/types'
import type { PortableDatabase } from './database'

export class MeasurementDao {
  constructor(private readonly db: PortableDatabase) {}

  public listRepairsByPipe(pipeId: number): RepairRecordDto[] {
    return this.db
      .all<Record<string, unknown>>(
        'SELECT * FROM repair_records WHERE pipe_id = ? ORDER BY COALESCE(repair_date, "9999-12-31"), id',
        [pipeId],
      )
      .map((r) => ({
        id: Number(r.id),
        pipe_id: Number(r.pipe_id),
        repair_date: r.repair_date === null ? null : String(r.repair_date),
        raw_date_label: String(r.raw_date_label),
        repair_type: String(r.repair_type) as RepairType,
        note: String(r.note ?? ''),
      }))
  }

  public addRepairIfMissing(entry: {
    pipe_id: number
    repair_date: string | null
    raw_date_label: string
    repair_type: RepairType
    note: string
    created_by_upload_log_id?: number | null
  }): void {
    const existing = this.db.get<{ id: number }>(
      'SELECT id FROM repair_records WHERE pipe_id = ? AND raw_date_label = ?',
      [entry.pipe_id, entry.raw_date_label],
    )
    if (existing) return
    this.db.run(
      `INSERT INTO repair_records (pipe_id, repair_date, raw_date_label, repair_type, note, created_by_upload_log_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        entry.pipe_id,
        entry.repair_date,
        entry.raw_date_label,
        entry.repair_type,
        entry.note,
        entry.created_by_upload_log_id ?? null,
      ],
    )
  }

  public listMeasurementsByPipe(
    pipeId: number,
    settings: WearSettingsDto,
    perPointRates: PerPointRateDto[] = [],
  ): MeasurementDto[] {
    const mRows = this.db.all<Record<string, unknown>>(
      'SELECT * FROM measurements WHERE pipe_id = ? ORDER BY measured_at DESC, id DESC',
      [pipeId],
    )
    return mRows.map((m) => {
      const mId = Number(m.id)
      const count = Number(m.points_count)
      const pts = this.db
        .all<Record<string, unknown>>(
          'SELECT * FROM measurement_points WHERE measurement_id = ? ORDER BY point_index ASC',
          [mId],
        )
        .map((p) => {
          const idx = Number(p.point_index)
          const rateObj = perPointRates.find((r) => r.point_index === idx)
          return {
            id: Number(p.id),
            measurement_id: mId,
            point_index: idx,
            angle_deg: computePointAngle(idx, count, settings),
            thickness_mm: p.thickness_mm === null ? null : Number(p.thickness_mm),
            imported_thickness_mm:
              p.imported_thickness_mm === null ? null : Number(p.imported_thickness_mm),
            is_manual_edit: Boolean(p.is_manual_edit),
            edit_reason: p.edit_reason === null ? null : String(p.edit_reason),
            edited_by: p.edited_by === null ? null : String(p.edited_by),
            edited_at: p.edited_at === null ? null : String(p.edited_at),
            deviation_mm: p.deviation_mm === null ? null : Number(p.deviation_mm),
            deviation_direction:
              p.deviation_direction === null
                ? null
                : (String(p.deviation_direction) as DeviationDirection),
            rate_mm_per_year: rateObj ? rateObj.rate_mm_per_year : null,
          }
        })

      return {
        id: mId,
        pipe_id: Number(m.pipe_id),
        measured_at: String(m.measured_at),
        points_count: count,
        min_thickness_mm: m.min_thickness_mm === null ? null : Number(m.min_thickness_mm),
        source: String(m.source) as 'import' | 'manual',
        protect_from_import: Boolean(m.protect_from_import),
        created_by: String(m.created_by),
        created_at: String(m.created_at),
        points: pts,
      }
    })
  }

  public findMeasurementByPipeAndDate(
    pipeId: number,
    measuredAt: string,
  ): { id: number; protect_from_import: boolean } | null {
    const r = this.db.get<{ id: number; protect_from_import: number }>(
      'SELECT id, protect_from_import FROM measurements WHERE pipe_id = ? AND measured_at = ?',
      [pipeId, measuredAt],
    )
    return r ? { id: Number(r.id), protect_from_import: Boolean(r.protect_from_import) } : null
  }

  public getMeasurementById(id: number): { id: number; pipe_id: number; measured_at: string } | null {
    const r = this.db.get<{ id: number; pipe_id: number; measured_at: string }>(
      'SELECT id, pipe_id, measured_at FROM measurements WHERE id = ?',
      [id],
    )
    return r ? { id: Number(r.id), pipe_id: Number(r.pipe_id), measured_at: String(r.measured_at) } : null
  }

  public upsertMeasurement(input: {
    pipe_id: number
    measured_at: string
    points: (number | null)[]
    source: 'import' | 'manual'
    upload_log_id?: number | null
    protect_from_import?: boolean
    created_by: string
  }): {
    measurement_id: number
    overwritten_manual_points: { point_index: number; prev: number | null; next: number | null }[]
  } {
    const valid = input.points.filter((v): v is number => v !== null)
    const minT = valid.length > 0 ? Math.min(...valid) : null
    const now = new Date().toISOString()

    return this.db.transaction(() => {
      const existing = this.findMeasurementByPipeAndDate(input.pipe_id, input.measured_at)
      const overwritten: { point_index: number; prev: number | null; next: number | null }[] = []

      if (existing) {
        const prevManualPts = this.db.all<{ point_index: number; thickness_mm: number | null }>(
          'SELECT point_index, thickness_mm FROM measurement_points WHERE measurement_id = ? AND is_manual_edit = 1',
          [existing.id],
        )
        for (const mp of prevManualPts) {
          const nextVal = input.points[mp.point_index - 1] ?? null
          overwritten.push({
            point_index: Number(mp.point_index),
            prev: mp.thickness_mm === null ? null : Number(mp.thickness_mm),
            next: nextVal,
          })
        }

        this.db.run(
          `UPDATE measurements
              SET points_count = ?, min_thickness_mm = ?, source = ?, upload_log_id = ?,
                  protect_from_import = COALESCE(?, protect_from_import)
            WHERE id = ?`,
          [
            input.points.length,
            minT,
            input.source,
            input.upload_log_id ?? null,
            input.protect_from_import === undefined ? null : input.protect_from_import ? 1 : 0,
            existing.id,
          ],
        )
        this.db.run('DELETE FROM measurement_points WHERE measurement_id = ?', [existing.id])
        input.points.forEach((val, idx) => {
          this.db.run(
            `INSERT INTO measurement_points
              (measurement_id, point_index, thickness_mm, imported_thickness_mm, is_manual_edit)
             VALUES (?, ?, ?, ?, 0)`,
            [existing.id, idx + 1, val, val],
          )
        })
        return { measurement_id: existing.id, overwritten_manual_points: overwritten }
      }

      const res = this.db.run(
        `INSERT INTO measurements
          (pipe_id, measured_at, points_count, min_thickness_mm, source, upload_log_id, protect_from_import, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.pipe_id,
          input.measured_at,
          input.points.length,
          minT,
          input.source,
          input.upload_log_id ?? null,
          input.protect_from_import ? 1 : 0,
          input.created_by,
          now,
        ],
      )
      const mId = res.lastInsertRowid
      input.points.forEach((val, idx) => {
        this.db.run(
          `INSERT INTO measurement_points
            (measurement_id, point_index, thickness_mm, imported_thickness_mm, is_manual_edit)
           VALUES (?, ?, ?, ?, 0)`,
          [mId, idx + 1, val, val],
        )
      })
      return { measurement_id: mId, overwritten_manual_points: [] }
    })
  }

  public updatePointManual(input: {
    measurement_id: number
    point_index: number
    thickness_mm: number | null
    reason: string
    edited_by: string
  }): { before_thickness: number | null; pipe_id: number } | null {
    const m = this.getMeasurementById(input.measurement_id)
    if (!m) return null
    const pt = this.db.get<{ thickness_mm: number | null }>(
      'SELECT thickness_mm FROM measurement_points WHERE measurement_id = ? AND point_index = ?',
      [input.measurement_id, input.point_index],
    )
    if (!pt) return null

    this.db.transaction(() => {
      this.db.run(
        `UPDATE measurement_points
            SET thickness_mm = ?, is_manual_edit = 1, edit_reason = ?, edited_by = ?, edited_at = ?
          WHERE measurement_id = ? AND point_index = ?`,
        [
          input.thickness_mm,
          input.reason,
          input.edited_by,
          new Date().toISOString(),
          input.measurement_id,
          input.point_index,
        ],
      )
      const remaining = this.db
        .all<{ thickness_mm: number | null }>(
          'SELECT thickness_mm FROM measurement_points WHERE measurement_id = ?',
          [input.measurement_id],
        )
        .map((r) => (r.thickness_mm === null ? null : Number(r.thickness_mm)))
        .filter((v): v is number => v !== null)
      const nextMin = remaining.length > 0 ? Math.min(...remaining) : null
      this.db.run('UPDATE measurements SET min_thickness_mm = ? WHERE id = ?', [
        nextMin,
        input.measurement_id,
      ])
    })

    return {
      before_thickness: pt.thickness_mm === null ? null : Number(pt.thickness_mm),
      pipe_id: m.pipe_id,
    }
  }

  public setProtectFromImport(measurementId: number, protect: boolean): void {
    this.db.run('UPDATE measurements SET protect_from_import = ? WHERE id = ?', [
      protect ? 1 : 0,
      measurementId,
    ])
  }

  public deleteMeasurement(measurementId: number): number | null {
    const m = this.getMeasurementById(measurementId)
    if (!m) return null
    this.db.run('DELETE FROM measurements WHERE id = ?', [measurementId])
    return m.pipe_id
  }

  public savePointDeviations(
    measurementId: number,
    deviations: { point_index: number; deviation_mm: number; direction: DeviationDirection }[],
  ): void {
    this.db.run(
      'UPDATE measurement_points SET deviation_mm = NULL, deviation_direction = NULL WHERE measurement_id = ?',
      [measurementId],
    )
    for (const d of deviations) {
      this.db.run(
        'UPDATE measurement_points SET deviation_mm = ?, deviation_direction = ? WHERE measurement_id = ? AND point_index = ?',
        [d.deviation_mm, d.direction, measurementId, d.point_index],
      )
    }
  }

  public savePipeStatus(status: PipeStatusDto): void {
    this.db.run(
      `INSERT INTO pipe_statuses
        (pipe_id, reference_date, status_code, is_emergency, has_negative_dynamics,
         approaching_action, next_action_code, recommendation, due_date, due_date_iso,
         remaining_months, min_thickness_mm, limiting_point_index, last_measured_at,
         last_measured_min_mm, projected_points_json, calc_mode, calc_mode_label,
         effective_rate_text, per_point_rates_json, is_approaching, has_deviation,
         deviation_summary, warnings_json, turn_aligned, recalculated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(pipe_id) DO UPDATE SET
         reference_date = excluded.reference_date,
         status_code = excluded.status_code,
         is_emergency = excluded.is_emergency,
         has_negative_dynamics = excluded.has_negative_dynamics,
         approaching_action = excluded.approaching_action,
         next_action_code = excluded.next_action_code,
         recommendation = excluded.recommendation,
         due_date = excluded.due_date,
         due_date_iso = excluded.due_date_iso,
         remaining_months = excluded.remaining_months,
         min_thickness_mm = excluded.min_thickness_mm,
         limiting_point_index = excluded.limiting_point_index,
         last_measured_at = excluded.last_measured_at,
         last_measured_min_mm = excluded.last_measured_min_mm,
         projected_points_json = excluded.projected_points_json,
         calc_mode = excluded.calc_mode,
         calc_mode_label = excluded.calc_mode_label,
         effective_rate_text = excluded.effective_rate_text,
         per_point_rates_json = excluded.per_point_rates_json,
         is_approaching = excluded.is_approaching,
         has_deviation = excluded.has_deviation,
         deviation_summary = excluded.deviation_summary,
         warnings_json = excluded.warnings_json,
         turn_aligned = excluded.turn_aligned,
         recalculated_at = excluded.recalculated_at`,
      [
        status.pipe_id,
        status.reference_date,
        status.status_code,
        status.is_emergency ? 1 : 0,
        status.has_negative_dynamics ? 1 : 0,
        status.approaching_action,
        status.next_action_code,
        status.recommendation,
        status.due_date,
        status.due_date_iso,
        status.remaining_months,
        status.min_thickness_mm,
        status.limiting_point_index,
        status.last_measured_at,
        status.last_measured_min_mm,
        JSON.stringify(status.projected_points),
        status.calc_mode,
        status.calc_mode_label,
        status.effective_rate_text,
        JSON.stringify(status.per_point_rates),
        status.is_approaching ? 1 : 0,
        status.has_deviation ? 1 : 0,
        status.deviation_summary,
        JSON.stringify(status.warnings),
        status.turn_aligned ? 1 : 0,
        status.recalculated_at,
      ],
    )
  }

  public listStalePipeIds(todayIso: string): number[] {
    return this.db
      .all<{ id: number }>(
        `SELECT p.id
           FROM pipes p
           LEFT JOIN pipe_statuses s ON s.pipe_id = p.id
          WHERE s.pipe_id IS NULL OR s.reference_date <> ?`,
        [todayIso],
      )
      .map((r) => Number(r.id))
  }

  public getPipeStatusMap(): Map<number, PipeStatusDto> {
    const map = new Map<number, PipeStatusDto>()
    const rows = this.db.all<Record<string, unknown>>('SELECT * FROM pipe_statuses')
    for (const r of rows) {
      map.set(Number(r.pipe_id), {
        pipe_id: Number(r.pipe_id),
        reference_date: String(r.reference_date ?? '1970-01-01'),
        status_code: String(r.status_code) as PipeStatusCode,
        is_emergency: Boolean(r.is_emergency),
        has_negative_dynamics: Boolean(r.has_negative_dynamics),
        approaching_action:
          r.approaching_action === null || r.approaching_action === undefined
            ? null
            : (String(r.approaching_action) as ActionCode),
        next_action_code:
          r.next_action_code === null || r.next_action_code === undefined
            ? null
            : (String(r.next_action_code) as ActionCode),
        recommendation: String(r.recommendation),
        due_date: String(r.due_date),
        due_date_iso:
          r.due_date_iso === null || r.due_date_iso === undefined ? null : String(r.due_date_iso),
        remaining_months: r.remaining_months === null ? null : Number(r.remaining_months),
        min_thickness_mm: r.min_thickness_mm === null ? null : Number(r.min_thickness_mm),
        limiting_point_index:
          r.limiting_point_index === null || r.limiting_point_index === undefined
            ? null
            : Number(r.limiting_point_index),
        last_measured_at:
          r.last_measured_at === null || r.last_measured_at === undefined
            ? null
            : String(r.last_measured_at),
        last_measured_min_mm:
          r.last_measured_min_mm === null || r.last_measured_min_mm === undefined
            ? null
            : Number(r.last_measured_min_mm),
        projected_points: JSON.parse(
          String(r.projected_points_json || '[]'),
        ) as ProjectedPointDto[],
        calc_mode: String(r.calc_mode) as PipeStatusDto['calc_mode'],
        calc_mode_label: String(r.calc_mode_label),
        effective_rate_text: String(r.effective_rate_text),
        per_point_rates: JSON.parse(String(r.per_point_rates_json || '[]')) as PerPointRateDto[],
        is_approaching: Boolean(r.is_approaching),
        has_deviation: Boolean(r.has_deviation),
        deviation_summary: String(r.deviation_summary ?? ''),
        warnings: JSON.parse(String(r.warnings_json || '[]')) as string[],
        turn_aligned: Boolean(r.turn_aligned),
        recalculated_at: String(r.recalculated_at),
      })
    }
    return map
  }

  public listPipesMeasuredInYear(yearStr: string): Set<number> {
    const rows = this.db.all<{ pipe_id: number }>(
      `SELECT DISTINCT pipe_id FROM measurements WHERE substr(measured_at, 1, 4) = ?`,
      [yearStr],
    )
    return new Set(rows.map((r) => Number(r.pipe_id)))
  }

  public insertUploadLog(report: Omit<UploadReportDto, 'id'>): number {
    const res = this.db.run(
      `INSERT INTO upload_logs
        (file_name, uploaded_by, uploaded_at, status, sheets_processed, sheets_skipped,
         rows_loaded, rows_skipped, deviations_count, overwritten_edits_count, report_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        report.file_name,
        report.uploaded_by,
        report.uploaded_at,
        report.status,
        report.sheets_processed,
        report.sheets_skipped,
        report.rows_loaded,
        report.rows_skipped,
        report.deviations_count,
        report.overwritten_edits_count,
        JSON.stringify({
          sheets: report.sheets,
          skipped_rows: report.skipped_rows,
          deviations: report.deviations,
          overwritten_edits: report.overwritten_edits,
        }),
      ],
    )
    return res.lastInsertRowid
  }

  public updateUploadLog(id: number, report: Omit<UploadReportDto, 'id'>): void {
    this.db.run(
      `UPDATE upload_logs
          SET status = ?, sheets_processed = ?, sheets_skipped = ?, rows_loaded = ?,
              rows_skipped = ?, deviations_count = ?, overwritten_edits_count = ?, report_json = ?
        WHERE id = ?`,
      [
        report.status,
        report.sheets_processed,
        report.sheets_skipped,
        report.rows_loaded,
        report.rows_skipped,
        report.deviations_count,
        report.overwritten_edits_count,
        JSON.stringify({
          sheets: report.sheets,
          skipped_rows: report.skipped_rows,
          deviations: report.deviations,
          overwritten_edits: report.overwritten_edits,
        }),
        id,
      ],
    )
  }

  public previewDeleteUpload(uploadLogId: number): DeleteUploadPreviewDto | null {
    const log = this.db.get<{ id: number; file_name: string }>(
      'SELECT id, file_name FROM upload_logs WHERE id = ?',
      [uploadLogId],
    )
    if (!log) return null

    const mRow = this.db.get<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM measurements WHERE upload_log_id = ?',
      [uploadLogId],
    )
    const measurementsToDelete = Number(mRow?.cnt ?? 0)

    const pipesToDeleteRows = this.db.all<{ id: number }>(
      `SELECT id FROM pipes
        WHERE created_by_upload_log_id = ?
          AND id NOT IN (
            SELECT DISTINCT pipe_id FROM measurements
             WHERE upload_log_id IS NULL OR upload_log_id <> ?
          )`,
      [uploadLogId, uploadLogId],
    )
    const deletePipeIds = new Set(pipesToDeleteRows.map((r) => Number(r.id)))

    const affectedRows = this.db.all<{ pipe_id: number }>(
      `SELECT DISTINCT pipe_id FROM measurements WHERE upload_log_id = ?
       UNION
       SELECT DISTINCT pipe_id FROM repair_records WHERE created_by_upload_log_id = ?`,
      [uploadLogId, uploadLogId],
    )
    const pipesToRecalculate = affectedRows.filter((r) => !deletePipeIds.has(Number(r.pipe_id))).length

    const manualRows = this.db.all<{ label: string; cnt: number }>(
      `SELECT p.label, COUNT(mp.id) AS cnt
         FROM measurement_points mp
         JOIN measurements m ON m.id = mp.measurement_id
         JOIN pipes p ON p.id = m.pipe_id
        WHERE m.upload_log_id = ? AND mp.is_manual_edit = 1
        GROUP BY p.id, p.label
        ORDER BY p.id`,
      [uploadLogId],
    )
    const manualEditsAffected = manualRows.reduce((s, r) => s + Number(r.cnt), 0)

    return {
      upload_log_id: uploadLogId,
      file_name: String(log.file_name),
      measurements_to_delete: measurementsToDelete,
      pipes_to_delete: deletePipeIds.size,
      pipes_to_recalculate: pipesToRecalculate,
      manual_edits_affected: manualEditsAffected,
      sample_manual_pipes: manualRows.slice(0, 8).map((r) => String(r.label)),
    }
  }

  public executeDeleteUpload(uploadLogId: number): {
    deleted_measurements: number
    deleted_pipes: number
    affected_remaining_pipe_ids: number[]
  } | null {
    const log = this.db.get<{ id: number }>('SELECT id FROM upload_logs WHERE id = ?', [uploadLogId])
    if (!log) return null

    return this.db.transaction(() => {
      const affected = new Set<number>(
        this.db
          .all<{ pipe_id: number }>(
            `SELECT DISTINCT pipe_id FROM measurements WHERE upload_log_id = ?
             UNION
             SELECT DISTINCT pipe_id FROM repair_records WHERE created_by_upload_log_id = ?`,
            [uploadLogId, uploadLogId],
          )
          .map((r) => Number(r.pipe_id)),
      )

      const delM = this.db.run('DELETE FROM measurements WHERE upload_log_id = ?', [uploadLogId])
      this.db.run('DELETE FROM repair_records WHERE created_by_upload_log_id = ?', [uploadLogId])

      const orphanPipes = this.db.all<{ id: number }>(
        `SELECT id FROM pipes
          WHERE created_by_upload_log_id = ?
            AND id NOT IN (SELECT DISTINCT pipe_id FROM measurements)`,
        [uploadLogId],
      )
      for (const p of orphanPipes) {
        this.db.run('DELETE FROM pipes WHERE id = ?', [p.id])
        affected.delete(Number(p.id))
      }

      // Prune empty pickets / lines / auto-created pipelines created solely by this upload
      this.db.run(
        `DELETE FROM pickets
          WHERE created_by_upload_log_id = ?
            AND id NOT IN (SELECT DISTINCT picket_id FROM pipes)`,
        [uploadLogId],
      )
      this.db.run(
        `DELETE FROM lines
          WHERE created_by_upload_log_id = ?
            AND id NOT IN (SELECT DISTINCT line_id FROM pickets)`,
        [uploadLogId],
      )
      this.db.run(
        `DELETE FROM pipelines
          WHERE created_by_upload_log_id = ? AND is_auto_created = 1
            AND id NOT IN (SELECT DISTINCT pipeline_id FROM lines)`,
        [uploadLogId],
      )

      this.db.run('DELETE FROM upload_logs WHERE id = ?', [uploadLogId])

      return {
        deleted_measurements: delM.changes,
        deleted_pipes: orphanPipes.length,
        affected_remaining_pipe_ids: Array.from(affected),
      }
    })
  }

  public listUploadLogs(): UploadLogSummaryDto[] {
    return this.db
      .all<Record<string, unknown>>('SELECT * FROM upload_logs ORDER BY id DESC LIMIT 100')
      .map((r) => ({
        id: Number(r.id),
        file_name: String(r.file_name),
        uploaded_by: String(r.uploaded_by),
        uploaded_at: String(r.uploaded_at),
        status: String(r.status) as 'success' | 'partial' | 'failed',
        sheets_processed: Number(r.sheets_processed),
        sheets_skipped: Number(r.sheets_skipped),
        rows_loaded: Number(r.rows_loaded),
        rows_skipped: Number(r.rows_skipped),
        deviations_count: Number(r.deviations_count),
        overwritten_edits_count: Number(r.overwritten_edits_count),
      }))
  }

  public getUploadLogDetail(id: number): UploadReportDto | null {
    const r = this.db.get<Record<string, unknown>>('SELECT * FROM upload_logs WHERE id = ?', [id])
    if (!r) return null
    const extra = JSON.parse(String(r.report_json || '{}')) as Pick<
      UploadReportDto,
      'sheets' | 'skipped_rows' | 'deviations' | 'overwritten_edits'
    >
    return {
      id: Number(r.id),
      file_name: String(r.file_name),
      uploaded_by: String(r.uploaded_by),
      uploaded_at: String(r.uploaded_at),
      status: String(r.status) as 'success' | 'partial' | 'failed',
      sheets_processed: Number(r.sheets_processed),
      sheets_skipped: Number(r.sheets_skipped),
      rows_loaded: Number(r.rows_loaded),
      rows_skipped: Number(r.rows_skipped),
      deviations_count: Number(r.deviations_count),
      overwritten_edits_count: Number(r.overwritten_edits_count),
      sheets: extra.sheets ?? [],
      skipped_rows: extra.skipped_rows ?? [],
      deviations: extra.deviations ?? [],
      overwritten_edits: extra.overwritten_edits ?? [],
    }
  }
}
