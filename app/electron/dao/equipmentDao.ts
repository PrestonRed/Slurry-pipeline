import { normalizePipelineName } from '../../src/domain/normalization'
import type { RegulationPipelineSeedDto } from '../../src/domain/types'
import type { PortableDatabase } from './database'

export interface PipelineEntity {
  id: number
  name: string
  normalized_name: string
  diameter_mm: number
  section_description: string
  default_group_code: 'К-1' | 'К-2' | 'К-3'
  is_auto_created: boolean
}

export interface LineEntity {
  id: number
  pipeline_id: number
  name: string
  sort_order: number
}

export interface PicketEntity {
  id: number
  line_id: number
  name: string
  sort_order: number
}

export interface PipeEntity {
  id: number
  picket_id: number
  line_id: number
  pipeline_id: number
  pipeline_name: string
  line_name: string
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
}

function mapPipeRow(r: Record<string, unknown>): PipeEntity {
  return {
    id: Number(r.id),
    picket_id: Number(r.picket_id),
    line_id: Number(r.line_id),
    pipeline_id: Number(r.pipeline_id),
    pipeline_name: String(r.pipeline_name),
    line_name: String(r.line_name),
    picket_name: String(r.picket_name),
    label: String(r.label),
    length_m: r.length_m === null ? null : Number(r.length_m),
    latitude: r.latitude === null ? null : String(r.latitude),
    longitude: r.longitude === null ? null : String(r.longitude),
    group_code: String(r.group_code) as 'К-1' | 'К-2' | 'К-3',
    is_corner: Boolean(r.is_corner),
    is_crossing: Boolean(r.is_crossing),
    is_bandage: Boolean(r.is_bandage),
    is_angle_marker: Boolean(r.is_angle_marker),
    is_measurable: Boolean(r.is_measurable),
    custom_period_months: r.custom_period_months === null ? null : Number(r.custom_period_months),
  }
}

export class EquipmentDao {
  constructor(private readonly db: PortableDatabase) {}

  public listRegulationCatalog(): RegulationPipelineSeedDto[] {
    return this.db
      .all<Record<string, unknown>>(
        'SELECT id, name, diameter_mm, section_description, default_group_code FROM pipelines ORDER BY id',
      )
      .map((r) => ({
        id: Number(r.id),
        name: String(r.name),
        diameter_mm: Number(r.diameter_mm),
        section_description: String(r.section_description),
        default_group_code: String(r.default_group_code) as 'К-1' | 'К-2' | 'К-3',
      }))
  }

  public findPipelineByNormalizedName(normalized: string): PipelineEntity | null {
    const r = this.db.get<Record<string, unknown>>(
      'SELECT * FROM pipelines WHERE normalized_name = ?',
      [normalized],
    )
    if (!r) {
      // Prefix fallback: e.g. "пв2" matches "пв2распределительный"
      const all = this.db.all<Record<string, unknown>>('SELECT * FROM pipelines ORDER BY id')
      const match = all.find(
        (row) =>
          String(row.normalized_name).startsWith(normalized) ||
          normalized.startsWith(String(row.normalized_name)),
      )
      if (!match) return null
      return this.mapPipeline(match)
    }
    return this.mapPipeline(r)
  }

  private mapPipeline(r: Record<string, unknown>): PipelineEntity {
    return {
      id: Number(r.id),
      name: String(r.name),
      normalized_name: String(r.normalized_name),
      diameter_mm: Number(r.diameter_mm),
      section_description: String(r.section_description),
      default_group_code: String(r.default_group_code) as 'К-1' | 'К-2' | 'К-3',
      is_auto_created: Boolean(r.is_auto_created),
    }
  }

  public ensurePipeline(
    name: string,
    autoCreated = false,
    diameterMm = 1220,
    uploadLogId?: number | null,
  ): PipelineEntity {
    const normalized = normalizePipelineName(name)
    const existing = this.findPipelineByNormalizedName(normalized)
    if (existing) return existing
    const res = this.db.run(
      `INSERT INTO pipelines (name, normalized_name, diameter_mm, section_description, default_group_code, is_auto_created, created_by_upload_log_id, created_at)
       VALUES (?, ?, ?, '', 'К-1', ?, ?, ?)`,
      [
        name.trim(),
        normalized,
        diameterMm,
        autoCreated ? 1 : 0,
        uploadLogId ?? null,
        new Date().toISOString(),
      ],
    )
    const row = this.db.get<Record<string, unknown>>('SELECT * FROM pipelines WHERE id = ?', [
      res.lastInsertRowid,
    ])!
    return this.mapPipeline(row)
  }

  public ensureLine(
    pipelineId: number,
    name: string,
    uploadLogId?: number | null,
  ): LineEntity {
    const trimmed = name.trim()
    const existing = this.db.get<Record<string, unknown>>(
      'SELECT * FROM lines WHERE pipeline_id = ? AND name = ?',
      [pipelineId, trimmed],
    )
    if (existing) {
      return {
        id: Number(existing.id),
        pipeline_id: Number(existing.pipeline_id),
        name: String(existing.name),
        sort_order: Number(existing.sort_order),
      }
    }
    const res = this.db.run(
      'INSERT INTO lines (pipeline_id, name, sort_order, created_by_upload_log_id) VALUES (?, ?, 0, ?)',
      [pipelineId, trimmed, uploadLogId ?? null],
    )
    return { id: res.lastInsertRowid, pipeline_id: pipelineId, name: trimmed, sort_order: 0 }
  }

  public ensurePicket(
    lineId: number,
    name: string,
    uploadLogId?: number | null,
  ): PicketEntity {
    const trimmed = name.trim()
    const existing = this.db.get<Record<string, unknown>>(
      'SELECT * FROM pickets WHERE line_id = ? AND name = ?',
      [lineId, trimmed],
    )
    if (existing) {
      return {
        id: Number(existing.id),
        line_id: Number(existing.line_id),
        name: String(existing.name),
        sort_order: Number(existing.sort_order),
      }
    }
    const res = this.db.run(
      'INSERT INTO pickets (line_id, name, sort_order, created_by_upload_log_id) VALUES (?, ?, 0, ?)',
      [lineId, trimmed, uploadLogId ?? null],
    )
    return { id: res.lastInsertRowid, line_id: lineId, name: trimmed, sort_order: 0 }
  }

  public listAllPipes(): PipeEntity[] {
    return this.db
      .all<Record<string, unknown>>(
        `SELECT p.*, pk.name AS picket_name, l.id AS line_id, l.name AS line_name,
                pv.id AS pipeline_id, pv.name AS pipeline_name
           FROM pipes p
           JOIN pickets pk ON pk.id = p.picket_id
           JOIN lines l ON l.id = pk.line_id
           JOIN pipelines pv ON pv.id = l.pipeline_id
          ORDER BY pv.id, l.id, pk.id, p.id`,
      )
      .map(mapPipeRow)
  }

  public getPipeById(pipeId: number): PipeEntity | null {
    const row = this.db.get<Record<string, unknown>>(
      `SELECT p.*, pk.name AS picket_name, l.id AS line_id, l.name AS line_name,
              pv.id AS pipeline_id, pv.name AS pipeline_name
         FROM pipes p
         JOIN pickets pk ON pk.id = p.picket_id
         JOIN lines l ON l.id = pk.line_id
         JOIN pipelines pv ON pv.id = l.pipeline_id
        WHERE p.id = ?`,
      [pipeId],
    )
    return row ? mapPipeRow(row) : null
  }

  public findPipeInPicket(picketId: number, label: string): PipeEntity | null {
    const row = this.db.get<{ id: number }>(
      'SELECT id FROM pipes WHERE picket_id = ? AND label = ?',
      [picketId, label.trim()],
    )
    return row ? this.getPipeById(row.id) : null
  }

  public createPipe(input: {
    picket_id: number
    label: string
    length_m: number | null
    latitude?: string | null
    longitude?: string | null
    group_code: 'К-1' | 'К-2' | 'К-3'
    is_corner: boolean
    is_crossing: boolean
    is_bandage: boolean
    is_angle_marker?: boolean
    is_measurable: boolean
    custom_period_months?: number | null
    raw_attributes_json?: string
    created_by_upload_log_id?: number | null
  }): PipeEntity {
    const now = new Date().toISOString()
    const res = this.db.run(
      `INSERT INTO pipes
        (picket_id, label, length_m, latitude, longitude, group_code,
         is_corner, is_crossing, is_bandage, is_angle_marker, is_measurable,
         custom_period_months, raw_attributes_json, created_by_upload_log_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.picket_id,
        input.label.trim(),
        input.length_m,
        input.latitude ?? null,
        input.longitude ?? null,
        input.group_code,
        input.is_corner ? 1 : 0,
        input.is_crossing ? 1 : 0,
        input.is_bandage ? 1 : 0,
        input.is_angle_marker ? 1 : 0,
        input.is_bandage ? 0 : input.is_measurable ? 1 : 0,
        input.custom_period_months ?? null,
        input.raw_attributes_json ?? '{}',
        input.created_by_upload_log_id ?? null,
        now,
        now,
      ],
    )
    return this.getPipeById(res.lastInsertRowid)!
  }

  public updatePipe(
    pipeId: number,
    patch: {
      picket_id: number
      label: string
      length_m: number | null
      latitude?: string | null
      longitude?: string | null
      group_code: 'К-1' | 'К-2' | 'К-3'
      is_corner: boolean
      is_crossing: boolean
      is_bandage: boolean
      is_measurable: boolean
      custom_period_months?: number | null
    },
  ): PipeEntity {
    this.db.run(
      `UPDATE pipes
          SET picket_id = ?, label = ?, length_m = ?, latitude = ?, longitude = ?, group_code = ?,
              is_corner = ?, is_crossing = ?, is_bandage = ?, is_measurable = ?,
              custom_period_months = ?, updated_at = ?
        WHERE id = ?`,
      [
        patch.picket_id,
        patch.label.trim(),
        patch.length_m,
        patch.latitude ?? null,
        patch.longitude ?? null,
        patch.group_code,
        patch.is_corner ? 1 : 0,
        patch.is_crossing ? 1 : 0,
        patch.is_bandage ? 1 : 0,
        patch.is_bandage ? 0 : patch.is_measurable ? 1 : 0,
        patch.custom_period_months ?? null,
        new Date().toISOString(),
        pipeId,
      ],
    )
    return this.getPipeById(pipeId)!
  }

  public movePipeToPicket(pipeId: number, targetPicketId: number): void {
    this.db.run('UPDATE pipes SET picket_id = ?, updated_at = ? WHERE id = ?', [
      targetPicketId,
      new Date().toISOString(),
      pipeId,
    ])
  }

  public movePicketToLine(picketId: number, targetLineId: number): void {
    this.db.run('UPDATE pickets SET line_id = ? WHERE id = ?', [targetLineId, picketId])
  }

  public moveLineToPipeline(lineId: number, targetPipelineId: number): void {
    this.db.run('UPDATE lines SET pipeline_id = ? WHERE id = ?', [targetPipelineId, lineId])
  }

  public getPicketById(picketId: number): PicketEntity | null {
    const r = this.db.get<Record<string, unknown>>('SELECT * FROM pickets WHERE id = ?', [picketId])
    return r
      ? {
          id: Number(r.id),
          line_id: Number(r.line_id),
          name: String(r.name),
          sort_order: Number(r.sort_order),
        }
      : null
  }

  public getLineById(lineId: number): LineEntity | null {
    const r = this.db.get<Record<string, unknown>>('SELECT * FROM lines WHERE id = ?', [lineId])
    return r
      ? {
          id: Number(r.id),
          pipeline_id: Number(r.pipeline_id),
          name: String(r.name),
          sort_order: Number(r.sort_order),
        }
      : null
  }

  public listChildPipeLabels(level: 'pv' | 'line' | 'picket', id: number): string[] {
    if (level === 'picket') {
      return this.db
        .all<{ label: string }>('SELECT label FROM pipes WHERE picket_id = ? ORDER BY id', [id])
        .map((r) => r.label)
    }
    if (level === 'line') {
      return this.db
        .all<{ label: string }>(
          'SELECT p.label FROM pipes p JOIN pickets pk ON pk.id = p.picket_id WHERE pk.line_id = ? ORDER BY p.id',
          [id],
        )
        .map((r) => r.label)
    }
    return this.db
      .all<{ label: string }>(
        `SELECT p.label FROM pipes p
           JOIN pickets pk ON pk.id = p.picket_id
           JOIN lines l ON l.id = pk.line_id
          WHERE l.pipeline_id = ? ORDER BY p.id`,
        [id],
      )
      .map((r) => r.label)
  }

  public deleteNodeCascade(level: 'pv' | 'line' | 'picket' | 'pipe', id: number): void {
    this.db.transaction(() => {
      if (level === 'pipe') {
        this.db.run('DELETE FROM pipes WHERE id = ?', [id])
        return
      }
      if (level === 'picket') {
        this.db.run('DELETE FROM pipes WHERE picket_id = ?', [id])
        this.db.run('DELETE FROM pickets WHERE id = ?', [id])
        return
      }
      if (level === 'line') {
        this.db.run(
          'DELETE FROM pipes WHERE picket_id IN (SELECT id FROM pickets WHERE line_id = ?)',
          [id],
        )
        this.db.run('DELETE FROM pickets WHERE line_id = ?', [id])
        this.db.run('DELETE FROM lines WHERE id = ?', [id])
        return
      }
      this.db.run(
        `DELETE FROM pipes WHERE picket_id IN (
           SELECT pk.id FROM pickets pk JOIN lines l ON l.id = pk.line_id WHERE l.pipeline_id = ?
         )`,
        [id],
      )
      this.db.run('DELETE FROM pickets WHERE line_id IN (SELECT id FROM lines WHERE pipeline_id = ?)', [
        id,
      ])
      this.db.run('DELETE FROM lines WHERE pipeline_id = ?', [id])
      this.db.run('DELETE FROM pipelines WHERE id = ?', [id])
    })
  }
}
