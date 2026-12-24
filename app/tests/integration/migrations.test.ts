import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { PortableDatabase } from '../../electron/dao/database'
import { EquipmentDao } from '../../electron/dao/equipmentDao'
import { runMigrations } from '../../electron/migrations/runner'

describe('SQLite migrations & defaults', () => {
  it('applies migrations idempotently, seeds 25 Regulation pipelines, and enforces CHECK constraints', async () => {
    const db = await PortableDatabase.open(':memory:')
    const migDir = path.resolve(__dirname, '../../electron/migrations')

    const first = runMigrations(db, migDir)
    expect(first).toEqual(['001_initial_schema.sql', '002_seed_defaults.sql'])

    const second = runMigrations(db, migDir)
    expect(second).toEqual([])

    const eqDao = new EquipmentDao(db)
    const catalog = eqDao.listRegulationCatalog()
    expect(catalog).toHaveLength(25)
    expect(catalog[0].name).toBe('ПВ 1')

    // CHECK constraint: turn_thickness_mm >= replace_thickness_mm
    expect(() =>
      db.run(
        "UPDATE criticality_groups SET replace_thickness_mm = 6.0, turn_thickness_mm = 4.0 WHERE code = 'К-1'",
      ),
    ).toThrow()

    db.close()
  })
})
