import ExcelJS from 'exceljs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { AccessDao } from '../../electron/dao/accessDao'
import { PortableDatabase } from '../../electron/dao/database'
import { DictionaryDao } from '../../electron/dao/dictionaryDao'
import { EquipmentDao } from '../../electron/dao/equipmentDao'
import { MeasurementDao } from '../../electron/dao/measurementDao'
import { runMigrations } from '../../electron/migrations/runner'
import { AccessService } from '../../electron/services/accessService'
import { DictionaryService } from '../../electron/services/dictionaryService'
import { EquipmentService } from '../../electron/services/equipmentService'
import { ExcelImportService } from '../../electron/services/excelImportService'
import { MeasurementService } from '../../electron/services/measurementService'
import { RbacGuard } from '../../electron/services/rbacGuard'
import { RecalculationService } from '../../electron/services/recalculationService'
import { ERROR_CODE, PIPE_STATUS } from '../../src/domain/types'

async function createTestApp() {
  const db = await PortableDatabase.open(':memory:')
  runMigrations(db, path.resolve(__dirname, '../../electron/migrations'))
  const accessDao = new AccessDao(db)
  const dictDao = new DictionaryDao(db)
  const eqDao = new EquipmentDao(db)
  const mDao = new MeasurementDao(db)
  const rbac = new RbacGuard(accessDao)
  const recalc = new RecalculationService(eqDao, mDao, dictDao)

  return {
    db,
    access: new AccessService(accessDao, rbac, ':memory:'),
    equipment: new EquipmentService(db, eqDao, mDao, accessDao, rbac, recalc),
    measurement: new MeasurementService(eqDao, mDao, dictDao, accessDao, rbac, recalc),
    dictionary: new DictionaryService(dictDao, accessDao, rbac, recalc),
    excelImport: new ExcelImportService(db, eqDao, mDao, dictDao, accessDao, rbac, recalc),
  }
}

describe('Integration: Equipment CRUD + Drag-and-Drop + CR-3 + Excel + RBAC', () => {
  it('supports equipment create, drag-and-drop transfer with undo, delete-guard, and CR-3 point editing', async () => {
    const app = await createTestApp()

    const { created_pipe_id: pipeId } = app.equipment.createObject({
      pv_name: 'ПВ 1',
      line_name: 'Линия 1',
      picket_name: 'ПК 0',
      pipe_label: '1,0,1',
      group_code: 'К-1',
      length_m: 11.2,
      init_thickness_mm: 8.5,
      is_corner: false,
      is_crossing: false,
      is_bandage: false,
      is_measurable: true,
      initial_repair: '2022 М',
    })

    app.equipment.createObject({
      pv_name: 'ПВ 1',
      line_name: 'Линия 1',
      picket_name: 'ПК 1',
      pipe_label: '1,1,1',
      group_code: 'К-1',
      length_m: 10.5,
      init_thickness_mm: 9.0,
      is_corner: false,
      is_crossing: false,
      is_bandage: false,
      is_measurable: true,
    })

    const treeBefore = app.equipment.getEquipmentTree()
    const pk0 = treeBefore.pipelines[0].lines[0].pickets.find((p) => p.name === 'ПК 0')!
    const pk1 = treeBefore.pipelines[0].lines[0].pickets.find((p) => p.name === 'ПК 1')!

    // Delete-guard refuses deleting non-empty picket
    expect(() => app.equipment.deleteNode('picket', pk0.id, false)).toThrow(/Обычное удаление запрещено/)

    // Drag-and-drop transfer pipe 1,0,1 -> ПК 1 + undo
    const { undo_token } = app.equipment.transferPipe(pipeId, pk1.id)
    expect(app.measurement.getPipePassport(pipeId).pipe.picket_name).toBe('ПК 1')
    expect(app.equipment.undoMove(undo_token).restored).toBe(true)
    expect(app.measurement.getPipePassport(pipeId).pipe.picket_name).toBe('ПК 0')

    // CR-3 manual point edit requires reason & preserves original thickness
    const passportBefore = app.measurement.getPipePassport(pipeId)
    const mId = passportBefore.measurements[0].id
    expect(() =>
      app.measurement.editPoint({ measurement_id: mId, point_index: 3, thickness_mm: 4.5, reason: '' }),
    ).toThrow(/причину/)

    const afterEdit = app.measurement.editPoint({
      measurement_id: mId,
      point_index: 3,
      thickness_mm: 4.5,
      reason: 'Уточнение по акту №15',
    })
    expect(afterEdit.pipe.status.status_code).toBe(PIPE_STATUS.REPLACE)
    const pt3 = afterEdit.measurements[0].points.find((p) => p.point_index === 3)!
    expect(pt3.thickness_mm).toBe(4.5)
    expect(pt3.imported_thickness_mm).toBe(8.5)
    expect(pt3.is_manual_edit).toBe(true)

    // Validation: turn < replace rejected
    const { groups, levels } = app.dictionary.getThresholds()
    expect(() =>
      app.dictionary.saveThresholds({
        groups: groups.map((g) => (g.code === 'К-1' ? { ...g, replace_thickness_mm: 7, turn_thickness_mm: 5 } : g)),
        levels,
      }),
    ).toThrow(/не может быть меньше/)

    // RBAC: switching to viewer blocks mutations
    const viewer = app.access.getState().users.find((u) => u.role === 'viewer')!
    app.access.switchCurrentUser(viewer.id)
    try {
      app.equipment.deleteNode('pipe', pipeId)
      throw new Error('Expected ForbiddenRoleError')
    } catch (err: unknown) {
      expect((err as { code?: string }).code).toBe(ERROR_CODE.FORBIDDEN_ROLE)
    }

    app.db.close()
  })

  it('imports Excel file, detects CR-4 deviations, and respects CR-3 protect_from_import flag', async () => {
    const app = await createTestApp()

    const makeWb = async (dateStr: string, t1: number) => {
      const wb = new ExcelJS.Workbook()
      const ws = wb.addWorksheet('ПВ1')
      ws.addRow(['Труба', 'Длина', 'Дата замера', 'Т. 1', 'Т. 2', 'Т. 3', 'Т. 4', 'Т. 5', 'Т. 6', 'Т. 7', 'Т. 8'])
      ws.addRow(['1,0,1', 10, dateStr, t1, 10, 10, 10, 10, 10, 10, 10])
      return new Uint8Array(await wb.xlsx.writeBuffer())
    }

    // 1st upload: 2024 measurement = 10.0 mm
    const r1 = await app.excelImport.importFromBuffer({
      buffer: await makeWb('19.08.2024', 10.0),
      file_name: 'm2024.xlsx',
      overwrite_manual: true,
      auto_create_pipelines: true,
    })
    expect(r1.rows_loaded).toBe(1)

    // 2nd upload: 2025 measurement drops sharply to 2.0 mm -> CR-4 deviation!
    const r2 = await app.excelImport.importFromBuffer({
      buffer: await makeWb('19.08.2025', 2.0),
      file_name: 'm2025.xlsx',
      overwrite_manual: true,
      auto_create_pipelines: true,
    })
    expect(r2.deviations_count).toBeGreaterThanOrEqual(1)

    // Protect 2025 measurement and re-import same date -> protected_kept = true
    const overview = app.equipment.getMatrixOverview()
    const pipeId = overview.pipelines[0].lines[0].pickets[0].pipes[0].id
    const passport = app.measurement.getPipePassport(pipeId)
    const m2025 = passport.measurements.find((m) => m.measured_at === '2025-08-19')!
    app.measurement.toggleProtectMeasurement(m2025.id, true)

    const r3 = await app.excelImport.importFromBuffer({
      buffer: await makeWb('19.08.2025', 9.9),
      file_name: 'm2025_reimport.xlsx',
      overwrite_manual: true,
      auto_create_pipelines: true,
    })
    expect(r3.overwritten_edits.some((e) => e.protected_kept)).toBe(true)

    app.db.close()
  })
})
