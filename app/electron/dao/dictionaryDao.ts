import { naturalCompareRu } from '../../src/domain/normalization'
import type {
  CriticalityGroupDto,
  CriticalityLevelDto,
  FeatureWearFactorDto,
  PipelineBriefDto,
  PipeStatusCode,
  ScopeLevel,
  WearRateOverrideDto,
  WearSectorPointOverrideDto,
  WearSectorProfileDto,
  WearSettingsDto,
} from '../../src/domain/types'
import type { PortableDatabase } from './database'

const STANDARD_POINT_COUNTS = [8, 12, 16, 20, 24, 32, 36, 44]

export class DictionaryDao {
  constructor(private readonly db: PortableDatabase) {}

  public listCriticalityGroups(): CriticalityGroupDto[] {
    return this.db
      .all<Record<string, unknown>>('SELECT * FROM criticality_groups ORDER BY code')
      .map((r) => ({
        code: String(r.code) as 'К-1' | 'К-2' | 'К-3',
        description: String(r.description),
        emergency_thickness_mm: Number(
          r.emergency_thickness_mm ?? Math.max(0, Number(r.replace_thickness_mm) - 1),
        ),
        replace_thickness_mm: Number(r.replace_thickness_mm),
        turn_thickness_mm: Number(r.turn_thickness_mm),
        alert_horizon_months: Number(r.alert_horizon_months),
        non_measurable_period_months: Number(r.non_measurable_period_months),
      }))
  }

  public getCriticalityGroup(code: string): CriticalityGroupDto {
    const groups = this.listCriticalityGroups()
    return groups.find((g) => g.code === code) ?? groups[0]
  }

  public saveCriticalityGroups(groups: CriticalityGroupDto[]): void {
    this.db.transaction(() => {
      for (const g of groups) {
        this.db.run(
          `UPDATE criticality_groups
             SET description = ?, emergency_thickness_mm = ?, replace_thickness_mm = ?,
                 turn_thickness_mm = ?, alert_horizon_months = ?, non_measurable_period_months = ?
           WHERE code = ?`,
          [
            g.description,
            g.emergency_thickness_mm,
            g.replace_thickness_mm,
            g.turn_thickness_mm,
            g.alert_horizon_months,
            g.non_measurable_period_months,
            g.code,
          ],
        )
      }
    })
  }

  public listCriticalityLevels(): CriticalityLevelDto[] {
    return this.db
      .all<Record<string, unknown>>('SELECT * FROM criticality_levels ORDER BY sort_order')
      .map((r) => ({
        code: String(r.code) as PipeStatusCode,
        name: String(r.name),
        color_token: String(r.color_token),
        sort_order: Number(r.sort_order),
        action_label: String(r.action_label),
        margin_upper_bound_mm:
          r.margin_upper_bound_mm === null ? null : Number(r.margin_upper_bound_mm),
      }))
  }

  public saveCriticalityLevels(levels: CriticalityLevelDto[]): void {
    this.db.transaction(() => {
      for (const l of levels) {
        this.db.run(
          `UPDATE criticality_levels
             SET name = ?, color_token = ?, sort_order = ?, action_label = ?, margin_upper_bound_mm = ?
           WHERE code = ?`,
          [l.name, l.color_token, l.sort_order, l.action_label, l.margin_upper_bound_mm, l.code],
        )
      }
    })
  }

  public getWearSettings(): WearSettingsDto {
    const r = this.db.get<Record<string, unknown>>('SELECT * FROM wear_settings WHERE id = 1')
    return {
      angular_offset_mode: (r?.angular_offset_mode as 'half_step' | 'custom') ?? 'half_step',
      custom_offset_deg: Number(r?.custom_offset_deg ?? 22.5),
      historical_enabled: Boolean(r?.historical_enabled ?? 1),
      min_consecutive_years: Number(r?.min_consecutive_years ?? 3),
      anomaly_rate_threshold_mm_year: Number(r?.anomaly_rate_threshold_mm_year ?? 15.0),
      deviation_threshold_mm: Number(r?.deviation_threshold_mm ?? 1.5),
      deviation_threshold_pct: Number(r?.deviation_threshold_pct ?? 30.0),
    }
  }

  public saveWearSettings(s: WearSettingsDto): void {
    this.db.run(
      `UPDATE wear_settings
         SET angular_offset_mode = ?, custom_offset_deg = ?, historical_enabled = ?,
             min_consecutive_years = ?, anomaly_rate_threshold_mm_year = ?,
             deviation_threshold_mm = ?, deviation_threshold_pct = ?
       WHERE id = 1`,
      [
        s.angular_offset_mode,
        s.custom_offset_deg,
        s.historical_enabled ? 1 : 0,
        s.min_consecutive_years,
        s.anomaly_rate_threshold_mm_year,
        s.deviation_threshold_mm,
        s.deviation_threshold_pct,
      ],
    )
  }

  public listWearOverrides(): WearRateOverrideDto[] {
    const rows = this.db.all<Record<string, unknown>>(
      'SELECT * FROM wear_rate_overrides ORDER BY id',
    )
    return rows.map((r) => {
      const level = String(r.scope_level) as ScopeLevel
      const scopeId = Number(r.scope_id)
      return {
        id: Number(r.id),
        scope_level: level,
        scope_id: scopeId,
        scope_label: this.resolveScopeLabel(level, scopeId),
        rate_mm_per_year: Number(r.rate_mm_per_year),
      }
    })
  }

  private resolveScopeLabel(level: ScopeLevel, scopeId: number): string {
    if (level === 'global') return 'Все пульповоды'
    if (level === 'pipeline') {
      const row = this.db.get<{ name: string }>('SELECT name FROM pipelines WHERE id = ?', [scopeId])
      return row?.name ?? `ПВ #${scopeId}`
    }
    if (level === 'line') {
      const row = this.db.get<{ name: string; pv: string }>(
        'SELECT l.name, p.name AS pv FROM lines l JOIN pipelines p ON p.id = l.pipeline_id WHERE l.id = ?',
        [scopeId],
      )
      return row ? `${row.pv} → ${row.name}` : `Линия #${scopeId}`
    }
    if (level === 'picket') {
      const row = this.db.get<{ name: string; ln: string; pv: string }>(
        `SELECT pk.name, l.name AS ln, p.name AS pv
           FROM pickets pk JOIN lines l ON l.id = pk.line_id JOIN pipelines p ON p.id = l.pipeline_id
          WHERE pk.id = ?`,
        [scopeId],
      )
      return row ? `${row.pv} → ${row.ln} → ${row.name}` : `Пикет #${scopeId}`
    }
    const row = this.db.get<{ label: string }>('SELECT label FROM pipes WHERE id = ?', [scopeId])
    return row ? `Труба ${row.label}` : `Труба #${scopeId}`
  }

  public upsertWearOverride(scopeLevel: ScopeLevel, scopeId: number, rateMmPerYear: number): void {
    this.db.run(
      `INSERT INTO wear_rate_overrides (scope_level, scope_id, rate_mm_per_year, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(scope_level, scope_id)
       DO UPDATE SET rate_mm_per_year = excluded.rate_mm_per_year, updated_at = excluded.updated_at`,
      [scopeLevel, scopeId, rateMmPerYear, new Date().toISOString()],
    )
  }

  public deleteWearOverride(scopeLevel: ScopeLevel, scopeId: number): void {
    if (scopeLevel === 'global') return
    this.db.run('DELETE FROM wear_rate_overrides WHERE scope_level = ? AND scope_id = ?', [
      scopeLevel,
      scopeId,
    ])
  }

  /**
   * Resolves effective 5-level cascade rate for a pipe: pipe -> picket -> line -> pipeline -> global.
   */
  public resolveCascadeRate(ids: {
    pipe_id: number
    picket_id: number
    line_id: number
    pipeline_id: number
  }): { rate_mm_per_year: number; source_level: ScopeLevel } {
    const order: [ScopeLevel, number][] = [
      ['pipe', ids.pipe_id],
      ['picket', ids.picket_id],
      ['line', ids.line_id],
      ['pipeline', ids.pipeline_id],
      ['global', 0],
    ]
    for (const [level, id] of order) {
      const r = this.db.get<{ rate_mm_per_year: number }>(
        'SELECT rate_mm_per_year FROM wear_rate_overrides WHERE scope_level = ? AND scope_id = ?',
        [level, id],
      )
      if (r) {
        return { rate_mm_per_year: Number(r.rate_mm_per_year), source_level: level }
      }
    }
    return { rate_mm_per_year: 4.5, source_level: 'global' }
  }

  public listSectors(): WearSectorProfileDto[] {
    return this.db
      .all<Record<string, unknown>>('SELECT * FROM wear_sector_profiles ORDER BY sort_order, id')
      .map((r) => ({
        id: Number(r.id),
        name: String(r.name),
        start_deg: Number(r.start_deg),
        end_deg: Number(r.end_deg),
        factor: Number(r.factor),
        sort_order: Number(r.sort_order),
      }))
  }

  public saveSectors(sectors: Omit<WearSectorProfileDto, 'id'>[]): void {
    this.db.transaction(() => {
      this.db.run('DELETE FROM wear_sector_profiles')
      sectors.forEach((s, idx) => {
        this.db.run(
          'INSERT INTO wear_sector_profiles (name, start_deg, end_deg, factor, sort_order) VALUES (?, ?, ?, ?, ?)',
          [s.name, s.start_deg, s.end_deg, s.factor, idx + 1],
        )
      })
    })
  }

  public listPointOverrides(): WearSectorPointOverrideDto[] {
    return this.db
      .all<Record<string, unknown>>(
        'SELECT points_count, point_index, factor FROM wear_sector_point_overrides ORDER BY points_count, point_index',
      )
      .map((r) => ({
        points_count: Number(r.points_count),
        point_index: Number(r.point_index),
        factor: Number(r.factor),
      }))
  }

  public savePointOverrides(overrides: WearSectorPointOverrideDto[]): void {
    const now = new Date().toISOString()
    this.db.transaction(() => {
      this.db.run('DELETE FROM wear_sector_point_overrides')
      for (const ov of overrides) {
        this.db.run(
          `INSERT INTO wear_sector_point_overrides (points_count, point_index, factor, updated_at)
           VALUES (?, ?, ?, ?)`,
          [ov.points_count, ov.point_index, ov.factor, now],
        )
      }
    })
  }

  public listPipelinesBrief(): PipelineBriefDto[] {
    return this.db
      .all<Record<string, unknown>>('SELECT id, name, diameter_mm FROM pipelines')
      .map((r) => ({
        id: Number(r.id),
        name: String(r.name),
        diameter_mm: Number(r.diameter_mm),
      }))
      .toSorted((a, b) => naturalCompareRu(a.name, b.name))
  }

  public listAvailablePointCounts(): number[] {
    const observed = this.db
      .all<{ points_count: number }>('SELECT DISTINCT points_count FROM measurements')
      .map((r) => Number(r.points_count))
      .filter((n) => n >= 8 && n <= 44)
    return Array.from(new Set([...STANDARD_POINT_COUNTS, ...observed])).toSorted((a, b) => a - b)
  }

  public listFeatureFactors(): FeatureWearFactorDto[] {
    return this.db
      .all<Record<string, unknown>>('SELECT * FROM feature_wear_factors ORDER BY feature_key')
      .map((r) => ({
        feature_key: String(r.feature_key),
        label: String(r.label),
        factor: Number(r.factor),
      }))
  }

  public saveFeatureFactors(factors: FeatureWearFactorDto[]): void {
    this.db.transaction(() => {
      for (const f of factors) {
        this.db.run(
          `INSERT INTO feature_wear_factors (feature_key, label, factor)
           VALUES (?, ?, ?)
           ON CONFLICT(feature_key) DO UPDATE SET label = excluded.label, factor = excluded.factor`,
          [f.feature_key, f.label, f.factor],
        )
      }
    })
  }
}
