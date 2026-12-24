import { ValidationError } from '../../src/domain/errors'
import type {
  CriticalityGroupDto,
  CriticalityLevelDto,
  FeatureWearFactorDto,
  ScopeLevel,
  WearConfigDto,
  WearSectorProfileDto,
  WearSettingsDto,
} from '../../src/domain/types'
import type { AccessDao } from '../dao/accessDao'
import type { DictionaryDao } from '../dao/dictionaryDao'
import type { RbacGuard } from './rbacGuard'
import type { RecalculationService } from './recalculationService'

export class DictionaryService {
  constructor(
    private readonly dictionaryDao: DictionaryDao,
    private readonly accessDao: AccessDao,
    private readonly rbac: RbacGuard,
    private readonly recalc: RecalculationService,
  ) {}

  public getWearConfig(): WearConfigDto {
    return {
      overrides: this.dictionaryDao.listWearOverrides(),
      settings: this.dictionaryDao.getWearSettings(),
      sectors: this.dictionaryDao.listSectors(),
      feature_factors: this.dictionaryDao.listFeatureFactors(),
    }
  }

  public saveWearConfig(input: {
    overrides: { scope_level: ScopeLevel; scope_id: number; rate_mm_per_year: number | null }[]
    settings: WearSettingsDto
    sectors: Omit<WearSectorProfileDto, 'id'>[]
    feature_factors: FeatureWearFactorDto[]
  }): { recalculated_pipes: number } {
    const actor = this.rbac.requireEditor()

    for (const ov of input.overrides) {
      if (ov.rate_mm_per_year !== null && ov.rate_mm_per_year < 0) {
        throw new ValidationError('Скорость износа не может быть отрицательной.')
      }
      if (ov.scope_level === 'global' && (ov.rate_mm_per_year === null || ov.rate_mm_per_year <= 0)) {
        throw new ValidationError('Глобальная скорость износа должна быть больше 0.')
      }
    }
    for (const s of input.sectors) {
      if (s.factor < 0) {
        throw new ValidationError('Коэффициент сектора не может быть отрицательным.')
      }
    }
    for (const f of input.feature_factors) {
      if (f.factor < 0) {
        throw new ValidationError('Коэффициент признака не может быть отрицательным.')
      }
    }

    for (const ov of input.overrides) {
      if (ov.rate_mm_per_year === null) {
        this.dictionaryDao.deleteWearOverride(ov.scope_level, ov.scope_id)
      } else {
        this.dictionaryDao.upsertWearOverride(ov.scope_level, ov.scope_id, ov.rate_mm_per_year)
      }
    }
    this.dictionaryDao.saveWearSettings(input.settings)
    if (input.sectors.length > 0) {
      this.dictionaryDao.saveSectors(input.sectors)
    }
    if (input.feature_factors.length > 0) {
      this.dictionaryDao.saveFeatureFactors(input.feature_factors)
    }

    const count = this.recalc.recalculateAll()
    this.accessDao.insertAudit({
      actor_login: actor.login,
      action_type: 'dictionary_update_wear',
      entity_type: 'wear_config',
      entity_id: '1',
      after_json: { recalculated_pipes: count },
    })
    return { recalculated_pipes: count }
  }

  public getThresholds(): {
    groups: CriticalityGroupDto[]
    levels: CriticalityLevelDto[]
  } {
    return {
      groups: this.dictionaryDao.listCriticalityGroups(),
      levels: this.dictionaryDao.listCriticalityLevels(),
    }
  }

  public saveThresholds(input: {
    groups: CriticalityGroupDto[]
    levels: CriticalityLevelDto[]
  }): { recalculated_pipes: number } {
    const actor = this.rbac.requireEditor()

    for (const g of input.groups) {
      if (g.turn_thickness_mm < g.replace_thickness_mm) {
        throw new ValidationError(
          `Ошибка проверки (${g.code}): толщина разворота (${g.turn_thickness_mm} мм) не может быть меньше толщины замены (${g.replace_thickness_mm} мм).`,
        )
      }
      if (g.alert_horizon_months < 1 || g.non_measurable_period_months < 1) {
        throw new ValidationError(`Горизонт оповещения и периодичность (${g.code}) должны быть не меньше 1 мес.`)
      }
    }

    this.dictionaryDao.saveCriticalityGroups(input.groups)
    this.dictionaryDao.saveCriticalityLevels(input.levels)

    const count = this.recalc.recalculateAll()
    this.accessDao.insertAudit({
      actor_login: actor.login,
      action_type: 'dictionary_update_thresholds',
      entity_type: 'criticality_groups',
      entity_id: 'all',
      after_json: { groups: input.groups, recalculated_pipes: count },
    })
    return { recalculated_pipes: count }
  }
}
