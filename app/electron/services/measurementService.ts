import { currentLocalDateIso } from '../../src/domain/calcEngine'
import { NotFoundError, ValidationError } from '../../src/domain/errors'
import type { PipePassportDto, ProjectedProfileDto } from '../../src/domain/types'
import type { AccessDao } from '../dao/accessDao'
import type { DictionaryDao } from '../dao/dictionaryDao'
import type { EquipmentDao } from '../dao/equipmentDao'
import type { MeasurementDao } from '../dao/measurementDao'
import type { RbacGuard } from './rbacGuard'
import type { RecalculationService } from './recalculationService'

export class MeasurementService {
  constructor(
    private readonly equipmentDao: EquipmentDao,
    private readonly measurementDao: MeasurementDao,
    private readonly dictionaryDao: DictionaryDao,
    private readonly accessDao: AccessDao,
    private readonly rbac: RbacGuard,
    private readonly recalc: RecalculationService,
  ) {}

  public getPipePassport(pipeId: number): PipePassportDto {
    const pipe = this.equipmentDao.getPipeById(pipeId)
    if (!pipe) throw new NotFoundError('Труба не найдена.')

    this.recalc.ensureFreshForToday()
    const statusMap = this.measurementDao.getPipeStatusMap()
    const status = statusMap.get(pipe.id) ?? this.recalc.recalculatePipeEntity(pipe)
    const settings = this.dictionaryDao.getWearSettings()
    const thresholds = this.dictionaryDao.getCriticalityGroup(pipe.group_code)
    const repairs = this.measurementDao.listRepairsByPipe(pipe.id)
    const measurements = this.measurementDao.listMeasurementsByPipe(
      pipe.id,
      settings,
      status.per_point_rates,
    )

    const limitingPt =
      status.limiting_point_index !== null
        ? status.projected_points.find((p) => p.point_index === status.limiting_point_index) ?? null
        : null

    const projectedProfile: ProjectedProfileDto = {
      reference_date: status.reference_date || currentLocalDateIso(),
      last_measured_at: status.last_measured_at,
      last_measured_min_mm: status.last_measured_min_mm,
      projected_min_mm: status.min_thickness_mm,
      limiting_point_index: status.limiting_point_index,
      limiting_point_rate: limitingPt?.rate_mm_per_year ?? null,
      points: status.projected_points,
    }

    return {
      pipe: {
        id: pipe.id,
        pipeline_id: pipe.pipeline_id,
        pipeline_name: pipe.pipeline_name,
        line_id: pipe.line_id,
        line_name: pipe.line_name,
        picket_id: pipe.picket_id,
        picket_name: pipe.picket_name,
        label: pipe.label,
        length_m: pipe.length_m,
        latitude: pipe.latitude,
        longitude: pipe.longitude,
        group_code: pipe.group_code,
        is_corner: pipe.is_corner,
        is_crossing: pipe.is_crossing,
        is_bandage: pipe.is_bandage,
        is_angle_marker: pipe.is_angle_marker,
        is_measurable: pipe.is_measurable,
        custom_period_months: pipe.custom_period_months,
        repairs_text: repairs.map((r) => r.raw_date_label),
        status,
      },
      repairs,
      measurements,
      thresholds,
      projected_profile: projectedProfile,
    }
  }

  public editPoint(input: {
    measurement_id: number
    point_index: number
    thickness_mm: number | null
    reason: string
  }): PipePassportDto {
    const actor = this.rbac.requireEditor()
    if (!input.reason.trim()) {
      throw new ValidationError('Укажите причину корректировки — это обязательное поле.')
    }
    if (input.thickness_mm !== null && (input.thickness_mm < 0 || input.thickness_mm > 100)) {
      throw new ValidationError('Толщина стенки должна быть в диапазоне от 0 до 100 мм.')
    }

    const rounded = input.thickness_mm === null ? null : Math.round(input.thickness_mm * 100) / 100
    const res = this.measurementDao.updatePointManual({
      measurement_id: input.measurement_id,
      point_index: input.point_index,
      thickness_mm: rounded,
      reason: input.reason.trim(),
      edited_by: actor.login,
    })
    if (!res) throw new NotFoundError('Замер или точка замера не найдены.')

    this.accessDao.insertAudit({
      actor_login: actor.login,
      action_type: 'measurement_edit_point',
      entity_type: 'measurement_point',
      entity_id: `${input.measurement_id}:${input.point_index}`,
      before_json: { thickness_mm: res.before_thickness },
      after_json: { thickness_mm: rounded },
      reason: input.reason.trim(),
    })

    this.recalc.recalculatePipe(res.pipe_id)
    return this.getPipePassport(res.pipe_id)
  }

  public addManualMeasurement(input: {
    pipe_id: number
    measured_at: string
    points: (number | null)[]
    protect_from_import: boolean
    reason?: string
  }): PipePassportDto {
    const actor = this.rbac.requireEditor()
    const pipe = this.equipmentDao.getPipeById(input.pipe_id)
    if (!pipe) throw new NotFoundError('Труба не найдена.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.measured_at)) {
      throw new ValidationError('Некорректный формат даты замера (ожидается ГГГГ-ММ-ДД).')
    }
    if (input.points.length < 1 || input.points.length > 44) {
      throw new ValidationError('Число контрольных точек должно быть от 1 до 44.')
    }

    const roundedPoints = input.points.map((v) =>
      v === null ? null : Math.round(v * 100) / 100,
    )
    const { measurement_id } = this.measurementDao.upsertMeasurement({
      pipe_id: pipe.id,
      measured_at: input.measured_at,
      points: roundedPoints,
      source: 'manual',
      protect_from_import: input.protect_from_import,
      created_by: actor.login,
    })

    this.accessDao.insertAudit({
      actor_login: actor.login,
      action_type: 'measurement_add_manual',
      entity_type: 'measurement',
      entity_id: String(measurement_id),
      after_json: { measured_at: input.measured_at, points_count: roundedPoints.length },
      reason: input.reason ?? null,
    })

    this.recalc.recalculatePipe(pipe.id)
    return this.getPipePassport(pipe.id)
  }

  public deleteMeasurement(measurementId: number, reason: string): PipePassportDto {
    const actor = this.rbac.requireEditor()
    if (!reason.trim()) {
      throw new ValidationError('Укажите причину удаления замера.')
    }
    const pipeId = this.measurementDao.deleteMeasurement(measurementId)
    if (pipeId === null) throw new NotFoundError('Замер не найден.')

    this.accessDao.insertAudit({
      actor_login: actor.login,
      action_type: 'measurement_delete',
      entity_type: 'measurement',
      entity_id: String(measurementId),
      reason: reason.trim(),
    })

    this.recalc.recalculatePipe(pipeId)
    return this.getPipePassport(pipeId)
  }

  public toggleProtectMeasurement(measurementId: number, protect: boolean): PipePassportDto {
    const actor = this.rbac.requireEditor()
    const m = this.measurementDao.getMeasurementById(measurementId)
    if (!m) throw new NotFoundError('Замер не найден.')
    this.measurementDao.setProtectFromImport(measurementId, protect)
    this.accessDao.insertAudit({
      actor_login: actor.login,
      action_type: 'measurement_toggle_protect',
      entity_type: 'measurement',
      entity_id: String(measurementId),
      after_json: { protect_from_import: protect },
    })
    return this.getPipePassport(m.pipe_id)
  }
}
