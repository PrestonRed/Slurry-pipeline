import { computePointAngle } from '../../src/domain/calcEngine'
import type {
  DeviationDirection,
  MeasurementDto,
  PerPointRateDto,
  PipeStatusCode,
  PipeStatusDto,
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
  }): void {
    const existing = this.db.get<{ id: number }>(
      'SELECT id FROM repair_records WHERE pipe_id = ? AND raw_date_label = ?',
      [entry.pipe_id, entry.raw_date_label],
    )
    if (existing) return
    this.db.run(
      'INSERT INTO repair_records (pipe_id, repair_date, raw_date_label, repair_type, note) VALUES (?, ?, ?, ?, ?)',
      [entry.pipe_id, entry.repair_date, entry.raw_date_label, entry.repair_type, entry.note],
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
              p.deviation_direction === null ? null : (String(p.deviation_direction) as DeviationDirection),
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
  }): { measurement_id: number; overwritten_manual_points: { point_index: number; prev: number | null; next: number | null }[] } {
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
        (pipe_id, status_code, recommendation, due_date, remaining_months, min_thickness_mm,
         calc_mode, calc_mode_label, effective_rate_text, per_point_rates_json,
         is_approaching, has_deviation, deviation_summary, warnings_json, turn_aligned, recalculated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(pipe_id) DO UPDATE SET
         status_code = excluded.status_code,
         recommendation = excluded.recommendation,
         due_date = excluded.due_date,
         remaining_months = excluded.remaining_months,
         min_thickness_mm = excluded.min_thickness_mm,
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
        status.status_code,
        status.recommendation,
        status.due_date,
        status.remaining_months,
        status.min_thickness_mm,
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

  public getPipeStatusMap(): Map<number, PipeStatusDto> {
    const map = new Map<number, PipeStatusDto>()
    const rows = this.db.all<Record<string, unknown>>('SELECT * FROM pipe_statuses')
    for (const r of rows) {
      map.set(Number(r.pipe_id), {
        pipe_id: Number(r.pipe_id),
        status_code: String(r.status_code) as PipeStatusCode,
        recommendation: String(r.recommendation),
        due_date: String(r.due_date),
        remaining_months: r.remaining_months === null ? null : Number(r.remaining_months),
        min_thickness_mm: r.min_thickness_mm === null ? null : Number(r.min_thickness_mm),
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
