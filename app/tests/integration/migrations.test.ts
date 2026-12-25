import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { PortableDatabase } from '../../electron/dao/database'
import { DictionaryDao } from '../../electron/dao/dictionaryDao'
import { EquipmentDao } from '../../electron/dao/equipmentDao'
import { runMigrations } from '../../electron/migrations/runner'

describe('SQLite migrations & defaults (001..003)', () => {
  it('applies 001..003 idempotently, seeds 25 Regulation pipelines, backfills emergency thresholds, and enforces CHECK constraints', async () => {
    const db = await PortableDatabase.open(':memory:')
    const migDir = path.resolve(__dirname, '../../electron/migrations')

    const first = runMigrations(db, migDir)
    expect(first).toEqual([
      '001_initial_schema.sql',
      '002_seed_defaults.sql',
      '003_feedback_v1.sql',
    ])

    const second = runMigrations(db, migDir)
    expect(second).toEqual([])

    const eqDao = new EquipmentDao(db)
    const catalog = eqDao.listRegulationCatalog()
    expect(catalog).toHaveLength(25)
    expect(catalog[0].name).toBe('ПВ 1')

    // 003 backfill: emergency = replace - 1 mm (К-1: 4.0, К-2: 3.0, К-3: 3.0)
    const dictDao = new DictionaryDao(db)
    const groups = dictDao.listCriticalityGroups()
    expect(groups.find((g) => g.code === 'К-1')?.emergency_thickness_mm).toBe(4.0)
    expect(groups.find((g) => g.code === 'К-2')?.emergency_thickness_mm).toBe(3.0)
    expect(groups.find((g) => g.code === 'К-3')?.emergency_thickness_mm).toBe(3.0)

    // CHECK constraint: turn_thickness_mm >= replace_thickness_mm
    expect(() =>
      db.run(
        "UPDATE criticality_groups SET replace_thickness_mm = 6.0, turn_thickness_mm = 4.0 WHERE code = 'К-1'",
      ),
    ).toThrow()

    // CHECK constraint: emergency_thickness_mm <= replace_thickness_mm
    expect(() =>
      db.run(
        "UPDATE criticality_groups SET emergency_thickness_mm = 6.5, replace_thickness_mm = 5.0 WHERE code = 'К-1'",
      ),
    ).toThrow()

    // wear_sector_point_overrides PK & CHECK constraints
    dictDao.savePointOverrides([{ points_count: 16, point_index: 4, factor: 1.8 }])
    expect(dictDao.listPointOverrides()).toEqual([{ points_count: 16, point_index: 4, factor: 1.8 }])

    expect(() =>
      db.run(
        'INSERT INTO wear_sector_point_overrides (points_count, point_index, factor, updated_at) VALUES (8, 9, 1.0, ?)',
        [new Date().toISOString()],
      ),
    ).toThrow()

    db.close()
  })
})
