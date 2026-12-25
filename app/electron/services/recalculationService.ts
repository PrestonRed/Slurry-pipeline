import {
  currentLocalDateIso,
  evaluateForecastDeviation,
  evaluatePipeStatus,
} from '../../src/domain/calcEngine'
import type { PipeStatusDto } from '../../src/domain/types'
import type { DictionaryDao } from '../dao/dictionaryDao'
import type { EquipmentDao, PipeEntity } from '../dao/equipmentDao'
import type { MeasurementDao } from '../dao/measurementDao'

export class RecalculationService {
  constructor(
    private readonly equipmentDao: EquipmentDao,
    private readonly measurementDao: MeasurementDao,
    private readonly dictionaryDao: DictionaryDao,
  ) {}

  public recalculatePipe(pipeId: number, referenceDateIso?: string): PipeStatusDto | null {
    const pipe = this.equipmentDao.getPipeById(pipeId)
    if (!pipe) return null
    return this.recalculatePipeEntity(pipe, referenceDateIso)
  }

  public recalculatePipeEntity(pipe: PipeEntity, referenceDateIso?: string): PipeStatusDto {
    const refDate = referenceDateIso ?? currentLocalDateIso()
    const settings = this.dictionaryDao.getWearSettings()
    const sectors = this.dictionaryDao.listSectors()
    const pointOverrides = this.dictionaryDao.listPointOverrides()
    const featureFactors = this.dictionaryDao.listFeatureFactors()
    const thresholds = this.dictionaryDao.getCriticalityGroup(pipe.group_code)
    const cascade = this.dictionaryDao.resolveCascadeRate({
      pipe_id: pipe.id,
      picket_id: pipe.picket_id,
      line_id: pipe.line_id,
      pipeline_id: pipe.pipeline_id,
    })

    const repairs = this.measurementDao.listRepairsByPipe(pipe.id)
    const measurements = this.measurementDao.listMeasurementsByPipe(pipe.id, settings)
    const calcSeries = measurements
      .toSorted((a, b) => a.measured_at.localeCompare(b.measured_at))
      .map((m) => ({
        id: m.id,
        measured_at: m.measured_at,
        points_count: m.points_count,
        points: m.points.map((p) => p.thickness_mm),
      }))

    const status = evaluatePipeStatus({
      pipe_id: pipe.id,
      is_corner: pipe.is_corner,
      is_crossing: pipe.is_crossing,
      is_bandage: pipe.is_bandage,
      is_angle_marker: pipe.is_angle_marker,
      is_measurable: pipe.is_measurable,
      custom_period_months: pipe.custom_period_months,
      cascade_rate_mm_year: cascade.rate_mm_per_year,
      thresholds,
      settings,
      sectors,
      point_overrides: pointOverrides,
      feature_factors: featureFactors,
      repairs,
      measurements: calcSeries,
      reference_date: refDate,
    })

    this.measurementDao.savePipeStatus(status)

    // Persist CR-4 deviations on latest measurement points
    if (calcSeries.length >= 2) {
      const prev = calcSeries[calcSeries.length - 2]
      const latest = calcSeries[calcSeries.length - 1]
      const deviations = evaluateForecastDeviation(prev, latest, status.per_point_rates, settings)
      this.measurementDao.savePointDeviations(latest.id, deviations)
    } else if (calcSeries.length === 1) {
      this.measurementDao.savePointDeviations(calcSeries[0].id, [])
    }

    return status
  }

  public recalculateAll(referenceDateIso?: string): number {
    const refDate = referenceDateIso ?? currentLocalDateIso()
    const pipes = this.equipmentDao.listAllPipes()
    for (const pipe of pipes) {
      this.recalculatePipeEntity(pipe, refDate)
    }
    return pipes.length
  }

  /**
   * FR-044: Guarantees all pipe_statuses are calculated on the current calendar date.
   * Recomputes only stale or missing statuses on startup / day rollover.
   */
  public ensureFreshForToday(todayIso?: string): number {
    const targetDate = todayIso ?? currentLocalDateIso()
    const staleIds = this.measurementDao.listStalePipeIds(targetDate)
    if (staleIds.length === 0) return 0
    for (const id of staleIds) {
      this.recalculatePipe(id, targetDate)
    }
    return staleIds.length
  }
}
