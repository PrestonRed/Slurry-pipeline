import { describe, expect, it } from 'vitest'
import {
  normalizePipelineName,
  parseExcelDate,
  parsePipeDesignation,
  parseRepairCell,
  parseRepairEntry,
  parseThicknessCell,
} from '../../src/domain/normalization'
import { REPAIR_TYPE } from '../../src/domain/types'

describe('normalization helpers', () => {
  it('normalizes shop-floor pipeline sheet names consistently', () => {
    expect(normalizePipelineName('ПВ1')).toBe('пв1')
    expect(normalizePipelineName('ПВ № 1')).toBe('пв1')
    expect(normalizePipelineName('ПВ №4')).toBe('пв4')
    expect(normalizePipelineName('ПВ 273 пр')).toBe('пв273пр')
  })

  it('parses numbers with comma, rounds to 0.01, maps Нет доступа to null, rejects garbage', () => {
    expect(parseThicknessCell(8.3000000000000007)).toBe(8.3)
    expect(parseThicknessCell('6,456')).toBe(6.46)
    expect(parseThicknessCell('Нет доступа')).toBeNull()
    expect(parseThicknessCell('н/д')).toBeNull()
    expect(parseThicknessCell('ошибка!')).toBeUndefined()
  })

  it('parses shop-floor repair notations', () => {
    expect(parseRepairEntry('06.23 М')).toMatchObject({
      repair_date: '2023-06-01',
      repair_type: REPAIR_TYPE.INSTALL,
    })
    expect(parseRepairEntry('окт.20 М')).toMatchObject({
      repair_date: '2020-10-01',
      repair_type: REPAIR_TYPE.INSTALL,
    })
    expect(parseRepairEntry('02.15 Р/П')).toMatchObject({
      repair_date: '2015-02-01',
      repair_type: REPAIR_TYPE.TURN_HALF,
    })
    expect(parseRepairCell('2020 М; 06.23 Р')).toHaveLength(2)
  })

  it('detects pipe hierarchy and special suffixes', () => {
    expect(parsePipeDesignation('1,2,4 переезд')).toMatchObject({
      line_name: 'Линия 1',
      picket_name: 'ПК 2',
      is_crossing: true,
      is_measurable: true,
    })
    expect(parsePipeDesignation('1,3,1 закопана')).toMatchObject({
      is_measurable: false,
    })
    expect(parsePipeDesignation('Бандаж')).toMatchObject({
      is_bandage: true,
      is_measurable: false,
    })
    expect(parsePipeDesignation('УГОЛ 45')).toMatchObject({
      is_angle_marker: true,
      is_measurable: false,
    })
  })

  it('parses Excel dates (Date, serial, DD.MM.YYYY)', () => {
    expect(parseExcelDate('19.08.2025')).toBe('2025-08-19')
    expect(parseExcelDate(new Date(Date.UTC(2025, 7, 19)))).toBe('2025-08-19')
    expect(parseExcelDate(45888)).toMatch(/^2025-08-/)
  })
})
