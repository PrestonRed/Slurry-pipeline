import { parseRepairEntry } from '../../src/domain/normalization'
import type { EquipmentDao } from '../dao/equipmentDao'
import type { MeasurementDao } from '../dao/measurementDao'
import type { RecalculationService } from './recalculationService'

/**
 * Seeds a clean initial set of realistic pipes on first GUI startup so a fresh portable
 * launch immediately displays a working matrix, multi-year OLS history, CR-4 deviation,
 * and drag-and-drop hierarchy before the user imports their own Excel files.
 */
export function seedStarterSampleIfEmpty(
  equipmentDao: EquipmentDao,
  measurementDao: MeasurementDao,
  recalc: RecalculationService,
): void {
  if (equipmentDao.listAllPipes().length > 0) return

  const pv1 = equipmentDao.ensurePipeline('ПВ 1')
  const line1 = equipmentDao.ensureLine(pv1.id, 'Линия 1')
  const pk0 = equipmentDao.ensurePicket(line1.id, 'ПК 0 (Стена ПНС)')
  const pk1 = equipmentDao.ensurePicket(line1.id, 'ПК 1')
  const pk2 = equipmentDao.ensurePicket(line1.id, 'ПК 2')

  const pv2 = equipmentDao.ensurePipeline('ПВ 2 распределительный')
  const line2 = equipmentDao.ensureLine(pv2.id, 'Линия 2')
  const pk12 = equipmentDao.ensurePicket(line2.id, 'ПК 12')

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
    recalc.recalculatePipeEntity(p, '2026-12-10')
  }

  // Pipe 1,0,1: 4 years + 180-deg turn in 06.2023 + CR-4 deviation
  addPipe({
    picketId: pk0.id,
    label: '1,0,1',
    lengthM: 7.2,
    group: 'К-1',
    repairs: ['окт.20 М', '06.23 Р'],
    measurements: [
      { date: '2022-08-15', points: [10.4, 10.6, 10.2, 10.5, 11.4, 11.2, 10.8, 10.9] },
      { date: '2023-08-18', points: [10.8, 10.6, 10.1, 8.6, 9.6, 9.8, 10.0, 10.3] },
      { date: '2024-08-20', points: [10.0, 9.8, 9.3, 7.6, 8.0, 8.5, 9.1, 9.6] },
      { date: '2025-08-19', points: [9.1, 9.0, 8.5, 4.8, 6.2, 7.1, 8.3, 8.9] },
    ],
  })

  // Pipe 1,0,2: needs turn (normative, 2 years)
  addPipe({
    picketId: pk0.id,
    label: '1,0,2',
    lengthM: 10.4,
    group: 'К-1',
    repairs: ['окт.20 М'],
    measurements: [
      { date: '2024-08-20', points: [11.4, 9.5, 10.5, 10.2, 11.0, 11.2, 11.1, 11.3] },
      { date: '2026-10-15', points: [10.8, 5.7, 8.1, 7.9, 9.6, 10.1, 9.9, 10.4] },
    ],
  })

  // Pipe 1,0,3: corner pipe approaching threshold
  addPipe({
    picketId: pk0.id,
    label: '1,0,3',
    lengthM: 8.4,
    group: 'К-1',
    corner: true,
    repairs: ['2022 М'],
    measurements: [
      { date: '2026-11-01', points: [12.0, 9.8, 7.2, 7.6, 11.9, 10.2, 7.5, 11.1] },
    ],
  })

  // Bandage
  addPipe({
    picketId: pk0.id,
    label: 'Бандаж (1,0)',
    lengthM: 0.17,
    group: 'К-1',
    bandage: true,
    measurable: false,
    repairs: [],
    measurements: [],
  })

  // Pipe 1,1,1: already turned -> replace priority
  addPipe({
    picketId: pk1.id,
    label: '1,1,1',
    lengthM: 11.17,
    group: 'К-1',
    repairs: ['сент.19 М', '06.23 Р'],
    measurements: [
      { date: '2023-08-18', points: [11.2, 10.8, 8.2, 8.8, 11.0, 10.6, 9.8, 10.9] },
      { date: '2024-08-20', points: [10.4, 9.9, 7.0, 7.5, 10.1, 9.7, 8.7, 9.9] },
      { date: '2026-10-15', points: [9.4, 8.9, 5.3, 6.1, 9.0, 8.7, 7.5, 8.8] },
    ],
  })

  // Pipe 1,1,2 crossing non-measurable (periodic FR-7.8)
  addPipe({
    picketId: pk1.id,
    label: '1,1,2 переезд',
    lengthM: 10.6,
    group: 'К-1',
    crossing: true,
    measurable: false,
    repairs: ['06.22 М'],
    measurements: [],
  })

  // Pipe 1,2,1: healthy historical OLS
  addPipe({
    picketId: pk2.id,
    label: '1,2,1',
    lengthM: 11.2,
    group: 'К-2',
    repairs: ['2021 М'],
    measurements: [
      { date: '2023-08-18', points: [12.0, 11.6, 10.8, 11.0, 11.9, 11.5, 10.9, 11.7] },
      { date: '2024-08-20', points: [11.3, 10.9, 10.0, 10.2, 11.2, 10.8, 10.1, 11.0] },
      { date: '2025-08-19', points: [10.6, 10.2, 9.1, 9.4, 10.5, 10.1, 9.3, 10.3] },
    ],
  })

  // Pipe 2,12,4 on PV 2
  addPipe({
    picketId: pk12.id,
    label: '2,12,4',
    lengthM: 11.5,
    group: 'К-2',
    repairs: ['2020 М'],
    measurements: [
      { date: '2026-11-10', points: [8.8, 7.6, 4.9, 5.8, 8.6, 8.1, 5.5, 8.2] },
    ],
  })
}
