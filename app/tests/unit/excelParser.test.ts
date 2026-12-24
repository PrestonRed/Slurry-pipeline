import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { parseExcelBuffer } from '../../src/domain/excelParser'

async function buildSampleWorkbookBuffer(): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook()

  // 1. Service sheet (should be skipped)
  const svc = wb.addWorksheet('накопит таблица')
  svc.addRow(['Сводка', 'Итого'])
  svc.addRow(['Всего', 100])

  // 2. Empty sheet (should be skipped)
  wb.addWorksheet('ПВ № 12')

  // 3. Valid pipeline sheet with merged cells, special rows, and 1 broken row
  const pv1 = wb.addWorksheet('ПВ1')
  pv1.addRow(['Труба', 'Длина', 'Дата замера', 'Ремонт', 'Т. 1', 'Т. 2', 'Т. 3', 'Т. 4', 'Т. 5', 'Т. 6', 'Т. 7', 'Т. 8'])
  pv1.addRow(['1,0,1', 7.2, '19.08.2025', 'окт.20 М; 06.23 Р', 9.1, 9.0, 8.5, 4.8, 6.2, 7.1, 8.3, 8.9])
  pv1.addRow(['1,0,2', '10,4', '', '2021 М', 'Нет доступа', '', '', '', '', 9.5, 9.8, 10.1])
  pv1.addRow(['УГОЛ', '', '', '', '', '', '', '', '', '', '', ''])
  pv1.addRow(['1,0,3', 8.4, '19.08.2025', '2022 М', 10.5, 9.8, 7.2, 7.6, 10.4, 9.9, 7.4, 10.2])
  pv1.addRow(['1,0,4', 'abc', '19.08.2025', '', 8.0, 8.0, 8.0, 8.0, 8.0, 8.0, 8.0, 8.0]) // broken length -> skipped

  // Merge date cell C2:C3 so row 3 inherits 19.08.2025
  pv1.mergeCells('C2:C3')
  // Merge "Нет доступа" across E3:I3 (5 points)
  pv1.mergeCells('E3:I3')

  const ab = await wb.xlsx.writeBuffer()
  return new Uint8Array(ab)
}

describe('excelParser (FR-6 + E-1..E-16)', () => {
  it('rejects non-.xlsx files and empty buffers', async () => {
    await expect(parseExcelBuffer(new Uint8Array([1, 2]), 'test.csv')).rejects.toThrow(/\.xlsx/)
    await expect(parseExcelBuffer(new Uint8Array([]), 'test.xlsx')).rejects.toThrow(/пуст/)
  })

  it('skips service/empty sheets, expands merged cells, flags УГОЛ neighbors, and skips bad rows without failing sheet', async () => {
    const buf = await buildSampleWorkbookBuffer()
    const parsed = await parseExcelBuffer(buf, 'shop_floor.xlsx')

    expect(parsed.sheets).toHaveLength(3)
    expect(parsed.sheets[0].status).toBe('skipped')
    expect(parsed.sheets[1].status).toBe('skipped')

    const pv1 = parsed.sheets[2]
    expect(pv1.status).toBe('partial')
    expect(pv1.skipped_rows).toHaveLength(1)
    expect(pv1.skipped_rows[0].row_number).toBe(6)

    // Row 2 (pipe 1,0,1)
    expect(pv1.rows[0].label).toBe('1,0,1')
    expect(pv1.rows[0].repairs).toHaveLength(2)

    // Row 3 (pipe 1,0,2) inherited merged date & 5 merged "Нет доступа" points
    expect(pv1.rows[1].measured_at).toBe('2025-08-19')
    expect(pv1.rows[1].points.slice(0, 5)).toEqual([null, null, null, null, null])
    expect(pv1.rows[1].points[5]).toBe(9.5)
    // Preceding pipe hinted as corner by row 4 УГОЛ
    expect(pv1.rows[1].is_corner).toBe(true)

    // Following pipe 1,0,3 also hinted as corner by row 4 УГОЛ
    expect(pv1.rows[3].is_corner).toBe(true)
  })
})
