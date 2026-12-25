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
    equipment: new EquipmentService(db, eqDao, mDao, accessDao, rbac, recalc, dictDao),
    measurement: new MeasurementService(eqDao, mDao, dictDao, accessDao, rbac, recalc),
    dictionary: new DictionaryService(dictDao, accessDao, rbac, recalc),
    excelImport: new ExcelImportService(db, eqDao, mDao, dictDao, accessDao, rbac, recalc),
  }
}

describe('Integration: v1 + v2 Feedback Flows', () => {
  it('supports equipment CRUD, drag-and-drop undo, CR-3 editing, emergency threshold validation, and RBAC', async () => {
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

    expect(() => app.equipment.deleteNode('picket', pk0.id, false)).toThrow(/Обычное удаление запрещено/)

    const { undo_token } = app.equipment.transferPipe(pipeId, pk1.id)
    expect(app.measurement.getPipePassport(pipeId).pipe.picket_name).toBe('ПК 1')
    expect(app.equipment.undoMove(undo_token).restored).toBe(true)
    expect(app.measurement.getPipePassport(pipeId).pipe.picket_name).toBe('ПК 0')

    // CR-3 manual point edit -> below emergency (3.5 <= 4.0)
    const passportBefore = app.measurement.getPipePassport(pipeId)
    expect(passportBefore.projected_profile.points).toHaveLength(8)
    const mId = passportBefore.measurements[0].id
    const afterEdit = app.measurement.editPoint({
      measurement_id: mId,
      point_index: 3,
      thickness_mm: 3.5,
      reason: 'Уточнение по акту №15',
    })
    expect(afterEdit.pipe.status.status_code).toBe(PIPE_STATUS.REPLACE)
    expect(afterEdit.pipe.status.is_emergency).toBe(true)

    // Validation: emergency > replace rejected & turn < replace rejected
    const { groups, levels } = app.dictionary.getThresholds()
    expect(() =>
      app.dictionary.saveThresholds({
        groups: groups.map((g) => (g.code === 'К-1' ? { ...g, emergency_thickness_mm: 5.5 } : g)),
        levels,
      }),
    ).toThrow(/аварийный порог/)

    expect(() =>
      app.dictionary.saveThresholds({
        groups: groups.map((g) => (g.code === 'К-1' ? { ...g, replace_thickness_mm: 7, turn_thickness_mm: 5 } : g)),
        levels,
      }),
    ).toThrow(/не может быть меньше/)

    // RBAC viewer blocks mutations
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

  it('computes 5-card KPI, hides bandages in Matrix, builds 24m forecast with cross-filter, and inherits due_date upward', async () => {
    const app = await createTestApp()

    // Template v2 round-trip import creates 1,0,1, 1,0,2 (corner), and Бандаж №1
    const tplBuf = await app.excelImport.buildTemplateBuffer()
    const rep = await app.excelImport.importFromBuffer({
      buffer: tplBuf,
      file_name: 'Шаблон_замеров_пульповодов_v2.xlsx',
      overwrite_manual: true,
      auto_create_pipelines: true,
      import_mode: 'strict_v2',
    })
    expect(rep.status).toBe('partial') // Sheet 1 Инструкция skipped, Sheet 2 loaded
    expect(rep.rows_loaded).toBe(3)
    expect(rep.rows_skipped).toBe(0)

    const matrix = app.equipment.getMatrixOverview()
    // Bandage hidden in Matrix, visible in Equipment
    expect(matrix.kpi.total).toBe(2)
    expect(matrix.kpi.hidden_bandages_count).toBe(1)
    expect(matrix.forecast_24m).toHaveLength(24)
    expect(matrix.pipelines[0].due_date).toMatch(/^\d{2}\.\d{4}$/)

    const eqTree = app.equipment.getEquipmentTree()
    expect(eqTree.pipelines[0].pipes_count).toBe(3)

    // Preview & delete upload rolls back imported pipes and measurements cleanly
    const preview = app.excelImport.previewDeleteUpload(rep.id)
    expect(preview.measurements_to_delete).toBe(2)
    expect(preview.pipes_to_delete).toBe(3)

    const delRes = app.excelImport.deleteUpload(rep.id)
    expect(delRes.deleted).toBe(true)
    expect(delRes.deleted_measurements).toBe(2)
    expect(delRes.deleted_pipes).toBe(3)
    expect(app.equipment.getMatrixOverview().kpi.total).toBe(0)

    app.db.close()
  })

  it('supports per-pipeline wear rates, point overrides, CR-4 deviations, and CR-3 protect_from_import', async () => {
    const app = await createTestApp()

    const makeWb = async (dateStr: string, t1: number) => {
      const wb = new ExcelJS.Workbook()
      const ws = wb.addWorksheet('ПВ1')
      ws.addRow(['Труба', 'Длина', 'Дата замера', 'Т. 1', 'Т. 2', 'Т. 3', 'Т. 4', 'Т. 5', 'Т. 6', 'Т. 7', 'Т. 8'])
      ws.addRow(['1,0,1', 10, dateStr, t1, 10, 10, 10, 10, 10, 10, 10])
      return new Uint8Array(await wb.xlsx.writeBuffer())
    }

    await app.excelImport.importFromBuffer({
      buffer: await makeWb('19.08.2024', 10.0),
      file_name: 'm2024.xlsx',
      overwrite_manual: true,
      auto_create_pipelines: true,
      import_mode: 'legacy_compat',
    })

    const r2 = await app.excelImport.importFromBuffer({
      buffer: await makeWb('19.08.2025', 2.0),
      file_name: 'm2025.xlsx',
      overwrite_manual: true,
      auto_create_pipelines: true,
      import_mode: 'legacy_compat',
    })
    expect(r2.deviations_count).toBeGreaterThanOrEqual(1)

    // Save per-pipeline wear override + point override for N=8 point 1
    const wearCfg = app.dictionary.getWearConfig()
    const pv1 = wearCfg.pipelines.find((p) => p.name === 'ПВ 1')!
    app.dictionary.saveWearConfig({
      overrides: [
        { scope_level: 'global', scope_id: 0, rate_mm_per_year: 4.5 },
        { scope_level: 'pipeline', scope_id: pv1.id, rate_mm_per_year: 6.0 },
      ],
      settings: wearCfg.settings,
      sectors: wearCfg.sectors.map(({ name, start_deg, end_deg, factor, sort_order }) => ({
        name,
        start_deg,
        end_deg,
        factor,
        sort_order,
      })),
      feature_factors: wearCfg.feature_factors,
      point_overrides: [{ points_count: 8, point_index: 1, factor: 2.0 }],
    })

    const overview = app.equipment.getMatrixOverview()
    const pipe = overview.pipelines[0].lines[0].pickets[0].pipes[0]
    expect(pipe.status.per_point_rates[0].rate_mm_per_year).toBeCloseTo(12.0, 1) // 6.0 * 2.0

    // Protect 2025 measurement and re-import same date -> protected_kept = true
    const passport = app.measurement.getPipePassport(pipe.id)
    const m2025 = passport.measurements.find((m) => m.measured_at === '2025-08-19')!
    app.measurement.toggleProtectMeasurement(m2025.id, true)

    const r3 = await app.excelImport.importFromBuffer({
      buffer: await makeWb('19.08.2025', 9.9),
      file_name: 'm2025_reimport.xlsx',
      overwrite_manual: true,
      auto_create_pipelines: true,
      import_mode: 'legacy_compat',
    })
    expect(r3.overwritten_edits.some((e) => e.protected_kept)).toBe(true)

    app.db.close()
  })
})
