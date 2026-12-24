import {
  ConflictDuplicateError,
  DeleteHasChildrenError,
  NotFoundError,
  ValidationError,
} from '../../src/domain/errors'
import { parseRepairEntry } from '../../src/domain/normalization'
import {
  CALC_MODE,
  PIPE_STATUS,
  type EquipmentTreeDto,
  type MatrixLineNodeDto,
  type MatrixOverviewDto,
  type MatrixPicketNodeDto,
  type MatrixPipelineNodeDto,
  type PipeStatusCode,
  type PipeSummaryDto,
} from '../../src/domain/types'
import type { AccessDao } from '../dao/accessDao'
import type { PortableDatabase } from '../dao/database'
import type { EquipmentDao, PipeEntity } from '../dao/equipmentDao'
import type { MeasurementDao } from '../dao/measurementDao'
import type { RbacGuard } from './rbacGuard'
import type { RecalculationService } from './recalculationService'

type UndoEntry =
  | { kind: 'pipe'; pipe_id: number; prev_picket_id: number }
  | { kind: 'picket'; picket_id: number; prev_line_id: number }
  | { kind: 'line'; line_id: number; prev_pipeline_id: number }

function statusRank(code: PipeStatusCode): number {
  if (code === PIPE_STATUS.REPLACE) return 0
  if (code === PIPE_STATUS.TURN) return 1
  if (code === PIPE_STATUS.OPERATE) return 2
  return 3
}

function aggregateStatus(pipes: PipeSummaryDto[]): {
  status_code: PipeStatusCode
  min_thickness_mm: number | null
  remaining_months: number | null
  replace_count: number
  turn_count: number
} {
  if (pipes.length === 0) {
    return {
      status_code: PIPE_STATUS.NODATA,
      min_thickness_mm: null,
      remaining_months: null,
      replace_count: 0,
      turn_count: 0,
    }
  }
  const worst = pipes.toSorted(
    (a, b) => statusRank(a.status.status_code) - statusRank(b.status.status_code),
  )[0]
  const mins = pipes
    .map((p) => p.status.min_thickness_mm)
    .filter((v): v is number => v !== null)
  const rems = pipes
    .map((p) => p.status.remaining_months)
    .filter((v): v is number => v !== null)

  return {
    status_code: worst.status.status_code,
    min_thickness_mm: mins.length > 0 ? Math.min(...mins) : null,
    remaining_months: rems.length > 0 ? Math.min(...rems) : null,
    replace_count: pipes.filter((p) => p.status.status_code === PIPE_STATUS.REPLACE).length,
    turn_count: pipes.filter((p) => p.status.status_code === PIPE_STATUS.TURN).length,
  }
}

export class EquipmentService {
  private readonly undoMap = new Map<string, UndoEntry>()

  constructor(
    private readonly db: PortableDatabase,
    private readonly equipmentDao: EquipmentDao,
    private readonly measurementDao: MeasurementDao,
    private readonly accessDao: AccessDao,
    private readonly rbac: RbacGuard,
    private readonly recalc: RecalculationService,
  ) {}

  private buildPipeSummaries(entities: PipeEntity[]): PipeSummaryDto[] {
    const statusMap = this.measurementDao.getPipeStatusMap()
    return entities.map((e) => {
      let status = statusMap.get(e.id)
      if (!status) {
        status = this.recalc.recalculatePipeEntity(e)
      }
      const repairs = this.measurementDao.listRepairsByPipe(e.id).map((r) => r.raw_date_label)
      return {
        id: e.id,
        pipeline_id: e.pipeline_id,
        pipeline_name: e.pipeline_name,
        line_id: e.line_id,
        line_name: e.line_name,
        picket_id: e.picket_id,
        picket_name: e.picket_name,
        label: e.label,
        length_m: e.length_m,
        latitude: e.latitude,
        longitude: e.longitude,
        group_code: e.group_code,
        is_corner: e.is_corner,
        is_crossing: e.is_crossing,
        is_bandage: e.is_bandage,
        is_angle_marker: e.is_angle_marker,
        is_measurable: e.is_measurable,
        custom_period_months: e.custom_period_months,
        repairs_text: repairs,
        status,
      }
    })
  }

  private groupIntoTree(
    summaries: PipeSummaryDto[],
    sortBy: 'criticality' | 'name',
  ): MatrixPipelineNodeDto[] {
    const catalog = new Map(this.equipmentDao.listRegulationCatalog().map((p) => [p.id, p]))
    const pvMap = new Map<number, PipeSummaryDto[]>()
    for (const p of summaries) {
      const list = pvMap.get(p.pipeline_id) ?? []
      list.push(p)
      pvMap.set(p.pipeline_id, list)
    }

    const pipelines: MatrixPipelineNodeDto[] = []
    for (const [pvId, pvPipes] of pvMap.entries()) {
      const lineMap = new Map<number, PipeSummaryDto[]>()
      for (const p of pvPipes) {
        const list = lineMap.get(p.line_id) ?? []
        list.push(p)
        lineMap.set(p.line_id, list)
      }

      const lines: MatrixLineNodeDto[] = []
      for (const [lineId, linePipes] of lineMap.entries()) {
        const pkMap = new Map<number, PipeSummaryDto[]>()
        for (const p of linePipes) {
          const list = pkMap.get(p.picket_id) ?? []
          list.push(p)
          pkMap.set(p.picket_id, list)
        }

        const pickets: MatrixPicketNodeDto[] = []
        for (const [pkId, pkPipes] of pkMap.entries()) {
          const sortedPipes = pkPipes.toSorted((a, b) =>
            sortBy === 'name'
              ? a.label.localeCompare(b.label, 'ru')
              : statusRank(a.status.status_code) - statusRank(b.status.status_code) ||
                a.label.localeCompare(b.label, 'ru'),
          )
          const agg = aggregateStatus(sortedPipes)
          pickets.push({
            id: pkId,
            name: sortedPipes[0].picket_name,
            ...agg,
            pipes: sortedPipes,
          })
        }

        const sortedPickets = pickets.toSorted((a, b) =>
          sortBy === 'name'
            ? a.name.localeCompare(b.name, 'ru')
            : statusRank(a.status_code) - statusRank(b.status_code) ||
              a.name.localeCompare(b.name, 'ru'),
        )
        const lineAgg = aggregateStatus(linePipes)
        lines.push({
          id: lineId,
          name: linePipes[0].line_name,
          ...lineAgg,
          pipes_count: linePipes.length,
          pickets: sortedPickets,
        })
      }

      const sortedLines = lines.toSorted((a, b) =>
        sortBy === 'name'
          ? a.name.localeCompare(b.name, 'ru')
          : statusRank(a.status_code) - statusRank(b.status_code) ||
            a.name.localeCompare(b.name, 'ru'),
      )
      const pvAgg = aggregateStatus(pvPipes)
      pipelines.push({
        id: pvId,
        name: pvPipes[0].pipeline_name,
        diameter_mm: catalog.get(pvId)?.diameter_mm ?? 1220,
        ...pvAgg,
        pipes_count: pvPipes.length,
        lines: sortedLines,
      })
    }

    return pipelines.toSorted((a, b) =>
      sortBy === 'name'
        ? a.name.localeCompare(b.name, 'ru')
        : statusRank(a.status_code) - statusRank(b.status_code) || a.name.localeCompare(b.name, 'ru'),
    )
  }

  public getMatrixOverview(params?: {
    filter?: 'all' | 'replace' | 'turn' | 'approaching' | 'deviation' | 'historical'
    search?: string
    sort_by?: 'criticality' | 'name'
  }): MatrixOverviewDto {
    const allSummaries = this.buildPipeSummaries(this.equipmentDao.listAllPipes())
    const kpi = {
      total: allSummaries.length,
      replace: allSummaries.filter((p) => p.status.status_code === PIPE_STATUS.REPLACE).length,
      turn: allSummaries.filter((p) => p.status.status_code === PIPE_STATUS.TURN).length,
      approaching: allSummaries.filter((p) => p.status.is_approaching).length,
      deviation: allSummaries.filter((p) => p.status.has_deviation).length,
      historical: allSummaries.filter((p) => p.status.calc_mode === CALC_MODE.HISTORICAL).length,
    }

    const filter = params?.filter ?? 'all'
    const search = (params?.search ?? '').trim().toLowerCase()
    const sortBy = params?.sort_by ?? 'criticality'

    const filtered = allSummaries.filter((p) => {
      if (filter === 'replace' && p.status.status_code !== PIPE_STATUS.REPLACE) return false
      if (filter === 'turn' && p.status.status_code !== PIPE_STATUS.TURN) return false
      if (filter === 'approaching' && !p.status.is_approaching) return false
      if (filter === 'deviation' && !p.status.has_deviation) return false
      if (filter === 'historical' && p.status.calc_mode !== CALC_MODE.HISTORICAL) return false
      if (search) {
        const hay =
          `${p.pipeline_name} ${p.line_name} ${p.picket_name} ${p.label} ${p.status.recommendation}`.toLowerCase()
        if (!hay.includes(search)) return false
      }
      return true
    })

    return {
      kpi,
      pipelines: this.groupIntoTree(filtered, sortBy),
    }
  }

  public getEquipmentTree(): EquipmentTreeDto {
    const allSummaries = this.buildPipeSummaries(this.equipmentDao.listAllPipes())
    return {
      pipelines: this.groupIntoTree(allSummaries, 'name'),
      regulation_catalog: this.equipmentDao.listRegulationCatalog(),
    }
  }

  public createObject(input: {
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
  }): { created_pipe_id: number } {
    const actor = this.rbac.requireEditor()
    if (!input.pv_name.trim() || !input.line_name.trim() || !input.picket_name.trim() || !input.pipe_label.trim()) {
      throw new ValidationError('Заполните обязательные поля: Пульповод, Линия, Пикет и Обозначение трубы.')
    }

    const createdPipe = this.db.transaction(() => {
      const pv = this.equipmentDao.ensurePipeline(input.pv_name)
      const line = this.equipmentDao.ensureLine(pv.id, input.line_name)
      const picket = this.equipmentDao.ensurePicket(line.id, input.picket_name)

      const dup = this.equipmentDao.findPipeInPicket(picket.id, input.pipe_label)
      if (dup) {
        throw new ConflictDuplicateError(
          `Труба «${input.pipe_label.trim()}» уже существует в «${pv.name} → ${line.name} → ${picket.name}».`,
        )
      }

      const pipe = this.equipmentDao.createPipe({
        picket_id: picket.id,
        label: input.pipe_label,
        length_m: input.length_m,
        group_code: input.group_code,
        is_corner: input.is_corner,
        is_crossing: input.is_crossing,
        is_bandage: input.is_bandage,
        is_measurable: input.is_measurable,
      })

      if (input.initial_repair?.trim()) {
        const parsed = parseRepairEntry(input.initial_repair)
        if (parsed) {
          this.measurementDao.addRepairIfMissing({ pipe_id: pipe.id, ...parsed })
        }
      }

      if (
        !input.is_bandage &&
        input.is_measurable &&
        input.init_thickness_mm !== null &&
        input.init_thickness_mm !== undefined
      ) {
        const t = Math.round(input.init_thickness_mm * 100) / 100
        const points = [t + 1.4, t + 1.0, t, t + 0.4, t + 1.3, t + 0.9, t + 0.3, t + 1.2].map(
          (v) => Math.round(v * 100) / 100,
        )
        this.measurementDao.upsertMeasurement({
          pipe_id: pipe.id,
          measured_at: new Date().toISOString().slice(0, 10),
          points,
          source: 'manual',
          created_by: actor.login,
        })
      }

      this.recalc.recalculatePipeEntity(pipe)
      this.accessDao.insertAudit({
        actor_login: actor.login,
        action_type: 'equipment_create',
        entity_type: 'pipe',
        entity_id: String(pipe.id),
        after_json: { pv: pv.name, line: line.name, picket: picket.name, label: pipe.label },
      })
      return pipe
    })

    return { created_pipe_id: createdPipe.id }
  }

  public updatePipe(input: {
    pipe_id: number
    pv_name: string
    line_name: string
    picket_name: string
    label: string
    group_code: 'К-1' | 'К-2' | 'К-3'
    length_m: number | null
    is_corner: boolean
    is_crossing: boolean
    is_bandage: boolean
    is_measurable: boolean
    add_repair_raw?: string
  }): PipeEntity {
    const actor = this.rbac.requireEditor()
    const existing = this.equipmentDao.getPipeById(input.pipe_id)
    if (!existing) throw new NotFoundError('Труба не найдена.')

    return this.db.transaction(() => {
      const pv = this.equipmentDao.ensurePipeline(input.pv_name)
      const line = this.equipmentDao.ensureLine(pv.id, input.line_name)
      const picket = this.equipmentDao.ensurePicket(line.id, input.picket_name)

      const dup = this.equipmentDao.findPipeInPicket(picket.id, input.label)
      if (dup && dup.id !== existing.id) {
        throw new ConflictDuplicateError(
          `Труба «${input.label.trim()}» уже существует в целевом пикете.`,
        )
      }

      const updated = this.equipmentDao.updatePipe(existing.id, {
        picket_id: picket.id,
        label: input.label,
        length_m: input.length_m,
        group_code: input.group_code,
        is_corner: input.is_corner,
        is_crossing: input.is_crossing,
        is_bandage: input.is_bandage,
        is_measurable: input.is_measurable,
      })

      if (input.add_repair_raw?.trim()) {
        const parsed = parseRepairEntry(input.add_repair_raw)
        if (parsed) {
          this.measurementDao.addRepairIfMissing({ pipe_id: updated.id, ...parsed })
        }
      }

      this.recalc.recalculatePipeEntity(updated)
      this.accessDao.insertAudit({
        actor_login: actor.login,
        action_type: 'equipment_update',
        entity_type: 'pipe',
        entity_id: String(updated.id),
        before_json: existing,
        after_json: updated,
      })
      return updated
    })
  }

  public transferPipe(pipeId: number, targetPicketId: number): { moved_pipe_id: number; undo_token: string } {
    const actor = this.rbac.requireEditor()
    const pipe = this.equipmentDao.getPipeById(pipeId)
    if (!pipe) throw new NotFoundError('Труба не найдена.')
    const targetPicket = this.equipmentDao.getPicketById(targetPicketId)
    if (!targetPicket) throw new NotFoundError('Целевой пикет не найден.')

    const dup = this.equipmentDao.findPipeInPicket(targetPicketId, pipe.label)
    if (dup && dup.id !== pipe.id) {
      throw new ConflictDuplicateError(
        `В целевом пикете уже существует труба с обозначением «${pipe.label}».`,
      )
    }

    const prevPicketId = pipe.picket_id
    this.db.transaction(() => {
      this.equipmentDao.movePipeToPicket(pipe.id, targetPicketId)
      const moved = this.equipmentDao.getPipeById(pipe.id)!
      this.recalc.recalculatePipeEntity(moved)
      this.accessDao.insertAudit({
        actor_login: actor.login,
        action_type: 'equipment_transfer_pipe',
        entity_type: 'pipe',
        entity_id: String(pipe.id),
        before_json: { picket_id: prevPicketId },
        after_json: { picket_id: targetPicketId },
      })
    })

    const token = `undo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    this.undoMap.set(token, { kind: 'pipe', pipe_id: pipe.id, prev_picket_id: prevPicketId })
    return { moved_pipe_id: pipe.id, undo_token: token }
  }

  public movePicket(picketId: number, targetLineId: number): { moved_picket_id: number; pipes_moved: number; undo_token: string } {
    const actor = this.rbac.requireEditor()
    const picket = this.equipmentDao.getPicketById(picketId)
    if (!picket) throw new NotFoundError('Пикет не найден.')
    const targetLine = this.equipmentDao.getLineById(targetLineId)
    if (!targetLine) throw new NotFoundError('Целевая линия не найдена.')

    const prevLineId = picket.line_id
    const childLabels = this.equipmentDao.listChildPipeLabels('picket', picket.id)

    this.db.transaction(() => {
      this.equipmentDao.movePicketToLine(picket.id, targetLineId)
      this.recalc.recalculateAll()
      this.accessDao.insertAudit({
        actor_login: actor.login,
        action_type: 'equipment_move_picket',
        entity_type: 'picket',
        entity_id: String(picket.id),
        before_json: { line_id: prevLineId },
        after_json: { line_id: targetLineId },
      })
    })

    const token = `undo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    this.undoMap.set(token, { kind: 'picket', picket_id: picket.id, prev_line_id: prevLineId })
    return { moved_picket_id: picket.id, pipes_moved: childLabels.length, undo_token: token }
  }

  public moveLine(lineId: number, targetPipelineId: number): { moved_line_id: number; pipes_moved: number; undo_token: string } {
    const actor = this.rbac.requireEditor()
    const line = this.equipmentDao.getLineById(lineId)
    if (!line) throw new NotFoundError('Линия не найдена.')

    const prevPvId = line.pipeline_id
    const childLabels = this.equipmentDao.listChildPipeLabels('line', line.id)

    this.db.transaction(() => {
      this.equipmentDao.moveLineToPipeline(line.id, targetPipelineId)
      this.recalc.recalculateAll()
      this.accessDao.insertAudit({
        actor_login: actor.login,
        action_type: 'equipment_move_line',
        entity_type: 'line',
        entity_id: String(line.id),
        before_json: { pipeline_id: prevPvId },
        after_json: { pipeline_id: targetPipelineId },
      })
    })

    const token = `undo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    this.undoMap.set(token, { kind: 'line', line_id: line.id, prev_pipeline_id: prevPvId })
    return { moved_line_id: line.id, pipes_moved: childLabels.length, undo_token: token }
  }

  public undoMove(undoToken: string): { restored: boolean } {
    const actor = this.rbac.requireEditor()
    const entry = this.undoMap.get(undoToken)
    if (!entry) return { restored: false }

    this.db.transaction(() => {
      if (entry.kind === 'pipe') {
        this.equipmentDao.movePipeToPicket(entry.pipe_id, entry.prev_picket_id)
      } else if (entry.kind === 'picket') {
        this.equipmentDao.movePicketToLine(entry.picket_id, entry.prev_line_id)
      } else {
        this.equipmentDao.moveLineToPipeline(entry.line_id, entry.prev_pipeline_id)
      }
      this.recalc.recalculateAll()
      this.accessDao.insertAudit({
        actor_login: actor.login,
        action_type: 'equipment_undo_move',
        entity_type: entry.kind,
        entity_id: undoToken,
      })
    })
    this.undoMap.delete(undoToken)
    return { restored: true }
  }

  public deleteNode(
    level: 'pv' | 'line' | 'picket' | 'pipe',
    id: number,
    cascade = false,
  ): { deleted: boolean } {
    const actor = this.rbac.requireEditor()

    if (level !== 'pipe' && !cascade) {
      const childLabels = this.equipmentDao.listChildPipeLabels(level, id)
      if (childLabels.length > 0) {
        throw new DeleteHasChildrenError(
          `Обычное удаление запрещено: внутри узла находятся вложенные трубы (${childLabels.length} шт.).`,
          {
            pipes_count: childLabels.length,
            sample_labels: childLabels.slice(0, 8),
          },
        )
      }
    }

    this.equipmentDao.deleteNodeCascade(level, id)
    this.accessDao.insertAudit({
      actor_login: actor.login,
      action_type: cascade ? 'equipment_delete_cascade' : 'equipment_delete',
      entity_type: level,
      entity_id: String(id),
    })
    return { deleted: true }
  }
}
