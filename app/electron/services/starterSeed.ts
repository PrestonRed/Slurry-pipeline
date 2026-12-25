import { currentLocalDateIso } from '../../src/domain/calcEngine'
import { parseRepairEntry } from '../../src/domain/normalization'
import type { EquipmentDao } from '../dao/equipmentDao'
import type { MeasurementDao } from '../dao/measurementDao'
import type { RecalculationService } from './recalculationService'

/**
 * Seeds a realistic initial dataset on first GUI startup so a fresh portable launch
 * immediately showcases v2 capabilities: 5 KPI cards (emergency, negative dynamics, coverage),
 * 24-month forecast chart, natural numeric sorting (ПВ 1 -> ПВ 2 -> ПВ 10), bandages hidden in
 * Matrix but visible in Equipment, multi-year OLS history, and transparent current-date projection.
 */
export function seedStarterSampleIfEmpty(
  equipmentDao: EquipmentDao,
  measurementDao: MeasurementDao,
  recalc: RecalculationService,
): void {
  if (equipmentDao.listAllPipes().length > 0) return

  const today = currentLocalDateIso()
  const year = Number(today.slice(0, 4))
  const prevYear = year - 1
  const twoYearsAgo = year - 2
  const threeYearsAgo = year - 3

  const pv1 = equipmentDao.ensurePipeline('ПВ 1')
  const line1 = equipmentDao.ensureLine(pv1.id, 'Линия 1')
  const pk0 = equipmentDao.ensurePicket(line1.id, 'ПК 0 (Стена ПНС)')
  const pk1 = equipmentDao.ensurePicket(line1.id, 'ПК 1')
  const pk2 = equipmentDao.ensurePicket(line1.id, 'ПК 2')

  const pv2 = equipmentDao.ensurePipeline('ПВ 2 распределительный')
  const line2 = equipmentDao.ensureLine(pv2.id, 'Линия 2')
  const pk10 = equipmentDao.ensurePicket(line2.id, 'ПК 10')

  const pv10 = equipmentDao.ensurePipeline('ПВ 10')
  const line10 = equipmentDao.ensureLine(pv10.id, 'Линия 1')
  const pk100 = equipmentDao.ensurePicket(line10.id, 'ПК 0')

  const addPipe = (cfg: {
    picketId: number
    label: string
    lengthM: number
    group: 'К-1' | 'К-2' | 'К-3'
    corner?: boolean
    crossing?: boolean
    bandage?: boolean
    measurable?: boolean
    repairs: string[]
    measurements: { date: string; points: (number | null)[] }[]
  }) => {
    const p = equipmentDao.createPipe({
      picket_id: cfg.picketId,
      label: cfg.label,
      length_m: cfg.lengthM,
      group_code: cfg.group,
      is_corner: Boolean(cfg.corner),
      is_crossing: Boolean(cfg.crossing),
      is_bandage: Boolean(cfg.bandage),
      is_measurable: cfg.measurable ?? true,
    })
    for (const r of cfg.repairs) {
      const parsed = parseRepairEntry(r)
      if (parsed) measurementDao.addRepairIfMissing({ pipe_id: p.id, ...parsed })
    }
    for (const m of cfg.measurements) {
      measurementDao.upsertMeasurement({
        pipe_id: p.id,
        measured_at: m.date,
        points: m.points,
        source: 'import',
        created_by: 'local_admin',
      })
    }
    recalc.recalculatePipeEntity(p, today)
  }

  // 1,0,1: Emergency replace (projected <= 4.0 mm) + 4-year OLS + 180-deg turn + CR-4 deviation
  addPipe({
    picketId: pk0.id,
    label: '1,0,1',
    lengthM: 7.2,
    group: 'К-1',
    repairs: ['окт.20 М', '06.23 Р'],
    measurements: [
      { date: `${threeYearsAgo}-08-15`, points: [10.4, 10.6, 10.2, 10.5, 11.4, 11.2, 10.8, 10.9] },
      { date: `${twoYearsAgo}-08-18`, points: [10.8, 10.6, 10.1, 8.6, 9.6, 9.8, 10.0, 10.3] },
      { date: `${prevYear}-08-20`, points: [10.0, 9.8, 9.3, 6.8, 8.0, 8.5, 9.1, 9.6] },
      { date: `${year}-09-15`, points: [9.1, 9.0, 8.5, 3.8, 6.2, 7.1, 8.3, 8.9] },
    ],
  })

  // 1,0,2: Needs turn now (5.7 mm <= 6.0 mm turn threshold for К-1)
  addPipe({
    picketId: pk0.id,
    label: '1,0,2',
    lengthM: 10.4,
    group: 'К-1',
    repairs: ['окт.20 М'],
    measurements: [
      { date: `${prevYear}-08-20`, points: [11.4, 9.5, 10.5, 10.2, 11.0, 11.2, 11.1, 11.3] },
      { date: `${year}-10-15`, points: [10.8, 5.7, 8.1, 7.9, 9.6, 10.1, 9.9, 10.4] },
    ],
  })

  // 1,0,3: Corner pipe approaching turn within horizon
  addPipe({
    picketId: pk0.id,
    label: '1,0,3',
    lengthM: 8.4,
    group: 'К-1',
    corner: true,
    repairs: ['2022 М'],
    measurements: [
      { date: `${year}-11-01`, points: [12.0, 9.8, 7.5, 7.8, 11.9, 10.2, 7.7, 11.1] },
    ],
  })

  // 1,0,10: Demonstrates natural numeric sorting (1,0,1 -> 1,0,2 -> 1,0,3 -> 1,0,10) + negative dynamics (9.6 -> 10.2)
  addPipe({
    picketId: pk0.id,
    label: '1,0,10',
    lengthM: 11.0,
    group: 'К-1',
    repairs: ['2022 М'],
    measurements: [
      { date: `${prevYear}-08-20`, points: [11.0, 10.6, 9.6, 9.8, 11.2, 10.8, 10.2, 10.9] },
      { date: `${year}-10-12`, points: [10.4, 10.0, 10.2, 9.4, 10.7, 10.2, 9.7, 10.3] },
    ],
  })

  // Bandages (hidden in Matrix by default, visible in Equipment)
  addPipe({
    picketId: pk0.id,
    label: 'Бандаж №1',
    lengthM: 0.17,
    group: 'К-1',
    bandage: true,
    measurable: false,
    repairs: [],
    measurements: [],
  })

  // 1,1,1: Already turned -> replace priority
  addPipe({
    picketId: pk1.id,
    label: '1,1,1',
    lengthM: 11.17,
    group: 'К-1',
    repairs: ['сент.19 М', '06.23 Р'],
    measurements: [
      { date: `${twoYearsAgo}-08-18`, points: [11.2, 10.8, 8.2, 8.8, 11.0, 10.6, 9.8, 10.9] },
      { date: `${prevYear}-08-20`, points: [10.4, 9.9, 7.0, 7.5, 10.1, 9.7, 8.7, 9.9] },
      { date: `${year}-10-15`, points: [9.4, 8.9, 5.2, 6.1, 9.0, 8.7, 7.5, 8.8] },
    ],
  })

  // 1,1,2: Crossing non-measurable (periodic FR-7.8)
  addPipe({
    picketId: pk1.id,
    label: '1,1,2 переезд',
    lengthM: 10.6,
    group: 'К-1',
    crossing: true,
    measurable: false,
    repairs: [`06.${String(year - 3).slice(-2)} М`],
    measurements: [],
  })

  // 1,2,1: Healthy historical OLS (measured last year only -> shows in current-year coverage gap)
  addPipe({
    picketId: pk2.id,
    label: '1,2,1',
    lengthM: 11.2,
    group: 'К-2',
    repairs: ['2021 М'],
    measurements: [
      { date: `${threeYearsAgo}-08-18`, points: [12.0, 11.6, 10.8, 11.0, 11.9, 11.5, 10.9, 11.7] },
      { date: `${twoYearsAgo}-08-20`, points: [11.3, 10.9, 10.0, 10.2, 11.2, 10.8, 10.1, 11.0] },
      { date: `${prevYear}-08-19`, points: [10.6, 10.2, 9.1, 9.4, 10.5, 10.1, 9.3, 10.3] },
    ],
  })

  // 2,10,4 on PV 2 (needs turn)
  addPipe({
    picketId: pk10.id,
    label: '2,10,4',
    lengthM: 11.5,
    group: 'К-2',
    repairs: ['2020 М'],
    measurements: [
      { date: `${year}-11-10`, points: [8.8, 7.6, 4.9, 5.8, 8.6, 8.1, 5.5, 8.2] },
    ],
  })

  // 2,10,5 on PV 2 (approaching replace in 24m window)
  addPipe({
    picketId: pk10.id,
    label: '2,10,5',
    lengthM: 11.2,
    group: 'К-2',
    repairs: ['2020 М', '06.23 Р'],
    measurements: [
      { date: `${year}-11-10`, points: [10.2, 9.4, 6.2, 6.8, 10.1, 9.5, 7.1, 9.8] },
    ],
  })

  // 10,0,1 on PV 10 (healthy pipe on ПВ 10 for natural sort verification)
  addPipe({
    picketId: pk100.id,
    label: '10,0,1',
    lengthM: 11.0,
    group: 'К-3',
    repairs: ['2023 М'],
    measurements: [
      { date: `${year}-10-20`, points: [11.8, 11.2, 8.8, 9.2, 11.5, 10.9, 9.4, 11.1] },
    ],
  })
}
