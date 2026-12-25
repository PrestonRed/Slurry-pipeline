import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { parseExcelBuffer } from '../../src/domain/excelParser'
import { buildTemplateV2Buffer } from '../../src/domain/excelTemplateV2'

async function buildLegacyShopFloorBuffer(): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook()

  // 1. Service sheet (should be skipped)
  const svc = wb.addWorksheet('накопит таблица')
  svc.addRow(['Сводка', 'Итого'])
  svc.addRow(['Всего', 100])

  // 2. Empty sheet (should be skipped)
  wb.addWorksheet('ПВ № 12')

  // 3. Shop-floor sheet with dateCol priority, unmerged date inheritance, bad length warning,
  // year repair column "23г.", and multiple bandages in same picket
  const pv1 = wb.addWorksheet('ПВ1')
  pv1.addRow([
    'Труба',
    'Длина',
    'Замер точки',
    'Дата замера',
    '23г.',
    'Т. 1',
    'Т. 2',
    'Т. 3',
    'Т. 4',
    'Т. 5',
    'Т. 6',
    'Т. 7',
    'Т. 8',
  ])
  pv1.addRow(['1,0,1', 7.2, 'ок', '19.08.2025', 'Р', 9.1, 9.0, 8.5, 4.8, 6.2, 7.1, 8.3, 8.9])
  // Unmerged empty date -> inherits 2025-08-19 with warning!
  pv1.addRow(['1,0,2', '10,4', '', '', '', 'Нет доступа', '', '', '', '', 9.5, 9.8, 10.1])
  pv1.addRow(['УГОЛ', '', '', '', '', '', '', '', '', '', '', '', ''])
  pv1.addRow(['1,0,3', 'abc', '', '19.08.2025', '', 10.5, 9.8, 7.2, 7.6, 10.4, 9.9, 7.4, 10.2]) // invalid length -> warning, NOT skipped
  pv1.addRow(['Бандаж', 0.2, '', '', '', '', '', '', '', '', '', '', ''])
  pv1.addRow(['Бандаж', 0.2, '', '', '', '', '', '', '', '', '', '', ''])

  pv1.mergeCells('F3:J3')

  const ab = await wb.xlsx.writeBuffer()
  return new Uint8Array(ab)
}

describe('excelParser (strict_v2 + legacy_compat)', () => {
  it('rejects non-.xlsx files and empty buffers', async () => {
    await expect(parseExcelBuffer(new Uint8Array([1, 2]), 'test.csv')).rejects.toThrow(/\.xlsx/)
    await expect(parseExcelBuffer(new Uint8Array([]), 'test.xlsx')).rejects.toThrow(/пуст/)
  })

  it('strict_v2: round-trips generated template v2 with Sheet 1 Инструкция skipped and 0 errors', async () => {
    const buf = await buildTemplateV2Buffer([
      { name: 'ПВ 1', diameter_mm: 1220, section_description: 'ПНС-1', default_group_code: 'К-1' },
    ])
    const parsed = await parseExcelBuffer(buf, 'Шаблон_замеров_пульповодов_v2.xlsx', 'strict_v2')

    expect(parsed.sheets).toHaveLength(2)
    expect(parsed.sheets[0].sheet_name).toBe('Инструкция')
    expect(parsed.sheets[0].status).toBe('skipped')

    const dataSheet = parsed.sheets[1]
    expect(dataSheet.sheet_name).toBe('ПВ 1')
    expect(dataSheet.status).toBe('loaded')
    expect(dataSheet.skipped_rows).toHaveLength(0)
    expect(dataSheet.rows).toHaveLength(3)
    expect(dataSheet.rows[0].label).toBe('1,0,1')
    expect(dataSheet.rows[0].measured_at).toBe('2027-10-15')
    expect(dataSheet.rows[1].is_corner).toBe(true)
    expect(dataSheet.rows[1].points[3]).toBeNull() // 'Н/Д'
    expect(dataSheet.rows[2].is_bandage).toBe(true)
    expect(dataSheet.rows[2].label).toBe('Бандаж №1')
  })

  it('strict_v2: rejects merged data cells and invalid object types', async () => {
    const buf = await buildTemplateV2Buffer()
    const wb = new ExcelJS.Workbook()
    const ab = new ArrayBuffer(buf.byteLength)
    new Uint8Array(ab).set(buf)
    await wb.xlsx.load(ab)
    const ws = wb.getWorksheet('ПВ 1')!
    ws.mergeCells('G2:G3')
    ws.getCell('D4').value = 'НеизвестныйТип'
    const modified = new Uint8Array(await wb.xlsx.writeBuffer())

    const parsed = await parseExcelBuffer(modified, 'bad_v2.xlsx', 'strict_v2')
    const dataSheet = parsed.sheets[1]
    expect(dataSheet.skipped_rows.length).toBeGreaterThanOrEqual(2)
    expect(dataSheet.skipped_rows.some((r) => r.reason.includes('объединённая ячейка'))).toBe(true)
    expect(dataSheet.skipped_rows.some((r) => r.reason.includes('Тип объекта'))).toBe(true)
  })

  it('legacy_compat: handles dateCol priority, unmerged date inheritance, length warning, year repair col, and sequential bandages', async () => {
    const buf = await buildLegacyShopFloorBuffer()
    const parsed = await parseExcelBuffer(buf, 'shop_floor.xlsx', 'legacy_compat')

    expect(parsed.sheets).toHaveLength(3)
    expect(parsed.sheets[0].status).toBe('skipped')
    expect(parsed.sheets[1].status).toBe('skipped')

    const pv1 = parsed.sheets[2]
    expect(pv1.status).toBe('loaded')
    expect(pv1.skipped_rows).toHaveLength(0)

    // Row 2: date parsed from "Дата замера" (col 4), repair augmented with year "2023"
    expect(pv1.rows[0].measured_at).toBe('2025-08-19')
    expect(pv1.rows[0].repairs[0].repair_date).toBe('2023-06-01')

    // Row 3: inherited unmerged date + merged "Нет доступа"
    expect(pv1.rows[1].measured_at).toBe('2025-08-19')
    expect(pv1.rows[1].warnings.some((w) => w.includes('унаследована'))).toBe(true)
    expect(pv1.rows[1].points.slice(0, 5)).toEqual([null, null, null, null, null])
    expect(pv1.rows[1].is_corner).toBe(true)

    // Row 5 (index 3 after УГОЛ): invalid length produces warning without dropping row
    expect(pv1.rows[3].label).toBe('1,0,3')
    expect(pv1.rows[3].length_m).toBeNull()
    expect(pv1.rows[3].warnings.some((w) => w.includes('длина'))).toBe(true)

    // Rows 6-7: sequential bandages in same picket
    expect(pv1.rows[4].label).toBe('Бандаж №1')
    expect(pv1.rows[5].label).toBe('Бандаж №2')
  })
})
