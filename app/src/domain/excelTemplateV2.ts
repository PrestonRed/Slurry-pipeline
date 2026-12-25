import ExcelJS from 'exceljs'
import type { RegulationPipelineSeedDto } from './types'

export const TEMPLATE_V2_VERSION = '2.0'
export const TEMPLATE_V2_MARKER = 'TEMPLATE_VERSION=2.0'
export const TEMPLATE_V2_INSTRUCTION_SHEET = 'Инструкция'

export const TEMPLATE_V2_OBJECT_TYPES = [
  'Труба',
  'Угловая',
  'Переезд',
  'Неизмеряемая',
  'Бандаж',
] as const

export type TemplateV2ObjectType = (typeof TEMPLATE_V2_OBJECT_TYPES)[number]

export const TEMPLATE_V2_REQUIRED_HEADERS = [
  'Линия',
  'Пикет',
  'Труба',
  'Тип объекта',
  'Группа критичности',
  'Длина, м',
  'Дата замера',
  'Широта',
  'Долгота',
  'История замен и разворотов',
  'Примечание',
] as const

export const TEMPLATE_V2_RULES: string[] = [
  'Лист 1 всегда называется «Инструкция» — его нельзя удалять или переименовывать; парсер пропускает его штатно.',
  'Начиная с Листа 2 и далее действует строгое правило: 1 лист = 1 пульповод (имя вкладки = наименование ПВ, например «ПВ 1», «ПВ 2 распределительный»).',
  'Строка 1 на каждом листе данных — фиксированные заголовки A1:K1 и контрольные точки Т. 1…Т. N (от 8 до 44) подряд без пропусков.',
  'Объединённые ячейки (Merged Cells) в строках данных строго запрещены; Дата замера (ДД.ММ.ГГГГ) указывается отдельно в каждой измеряемой строке.',
  'Столбец D «Тип объекта» заполняется строго из выпадающего списка: Труба / Угловая / Переезд / Неизмеряемая / Бандаж.',
  'Недоступная точка замера записывается строго как «Н/Д» (или «Нет доступа»); пустая ячейка внутри строки с замером не допускается.',
]

export const TEMPLATE_V2_COLUMN_SPECS = [
  { col: 'A', header: 'Линия', required: 'Да', format: 'Целое число >= 1', example: '1' },
  { col: 'B', header: 'Пикет', required: 'Да', format: 'Текст / целое >= 0', example: '0 (Стена ПНС)' },
  { col: 'C', header: 'Труба', required: 'Да', format: 'Уникальный код в пикете', example: '1,0,1 или Бандаж №1' },
  { col: 'D', header: 'Тип объекта', required: 'Да', format: 'Список: Труба / Угловая / Переезд / Неизмеряемая / Бандаж', example: 'Труба' },
  { col: 'E', header: 'Группа критичности', required: 'Нет', format: 'Список: К-1 / К-2 / К-3 (пусто = группа ПВ)', example: 'К-1' },
  { col: 'F', header: 'Длина, м', required: 'Нет', format: 'Число 0.01..500.00 (без «м»)', example: '11.20' },
  { col: 'G', header: 'Дата замера', required: 'Да*', format: 'ДД.ММ.ГГГГ в каждой измеряемой строке', example: '15.10.2027' },
  { col: 'H', header: 'Широта', required: 'Нет', format: 'Текст (сохраняет ведущие нули)', example: '64.64600' },
  { col: 'I', header: 'Долгота', required: 'Нет', format: 'Текст (сохраняет ведущие нули)', example: '030.74200' },
  { col: 'J', header: 'История замен и разворотов', required: 'Нет', format: 'ММ.ГГГГ Код через «;» (М / Р / Р/П)', example: '10.2020 М; 06.2023 Р' },
  { col: 'K', header: 'Примечание', required: 'Нет', format: 'Свободный текст до 500 символов', example: 'Замер после ревизии' },
  { col: 'L...', header: 'Т. 1 ... Т. N (8-44)', required: 'Да*', format: 'Число 0.00..50.00 или «Н/Д»', example: '9.10 | 8.90 | Н/Д' },
] as const

/**
 * Generates a deterministic strict v2 `.xlsx` template workbook with:
 * - Sheet 1: `Инструкция` (marker `TEMPLATE_VERSION=2.0`, 6 rules, column dictionary, common errors, 25 pipelines)
 * - Sheet 2: `ПВ 1` (sample data sheet with fixed headers A1:K1 + Т.1..Т.8, frozen header, Data Validation dropdowns, 3 sample rows)
 */
export async function buildTemplateV2Buffer(
  catalog: Pick<RegulationPipelineSeedDto, 'name' | 'diameter_mm' | 'section_description' | 'default_group_code'>[] = [],
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Система контроля износа пульповодов'
  wb.created = new Date()

  // ===== SHEET 1: ИНСТРУКЦИЯ =====
  const wsInfo = wb.addWorksheet(TEMPLATE_V2_INSTRUCTION_SHEET)
  wsInfo.columns = [
    { width: 10 },
    { width: 32 },
    { width: 12 },
    { width: 46 },
    { width: 28 },
  ]

  wsInfo.getCell('A1').value = 'Шаблон замеров пульповодов v2'
  wsInfo.getCell('A1').font = { bold: true, size: 14 }
  wsInfo.getCell('B1').value = TEMPLATE_V2_MARKER
  wsInfo.getCell('B1').font = { bold: true, color: { argb: 'FF1D4ED8' } }
  wsInfo.getCell('C1').value = `Версия: ${TEMPLATE_V2_VERSION}`
  wsInfo.getCell('D1').value = `Сформирован: ${new Date().toISOString().slice(0, 10)}`

  wsInfo.getCell('A3').value = '6 ОБЯЗАТЕЛЬНЫХ ПРАВИЛ ЗАПОЛНЕНИЯ'
  wsInfo.getCell('A3').font = { bold: true, size: 11 }
  TEMPLATE_V2_RULES.forEach((rule, idx) => {
    const r = 4 + idx
    wsInfo.getCell(`A${r}`).value = `${idx + 1}.`
    wsInfo.getCell(`B${r}`).value = rule
  })

  const specStart = 11
  wsInfo.getCell(`A${specStart}`).value = 'СТРУКТУРА СТОЛБЦОВ ЛИСТОВ ДАННЫХ (ЛИСТ 2 И ДАЛЕЕ)'
  wsInfo.getCell(`A${specStart}`).font = { bold: true, size: 11 }
  const specHeaderRow = wsInfo.getRow(specStart + 1)
  specHeaderRow.values = ['Колонка', 'Точный заголовок (стр. 1)', 'Обязательно', 'Формат / валидация', 'Пример']
  specHeaderRow.font = { bold: true }

  TEMPLATE_V2_COLUMN_SPECS.forEach((c, idx) => {
    const row = wsInfo.getRow(specStart + 2 + idx)
    row.values = [c.col, c.header, c.required, c.format, c.example]
  })

  const errStart = specStart + 2 + TEMPLATE_V2_COLUMN_SPECS.length + 2
  wsInfo.getCell(`A${errStart}`).value = 'ТИПОВЫЕ ОШИБКИ, КОТОРЫЕ ОТКЛОНИТ СТРОГИЙ ПАРСЕР'
  wsInfo.getCell(`A${errStart}`).font = { bold: true, size: 11 }
  const errorsList = [
    ['Объединённые ячейки в строках данных', 'Снимите объединение и продублируйте дату замера в каждой строке.'],
    ['Пустая дата замера при заполненных точках', 'Укажите дату в формате ДД.ММ.ГГГГ в столбце G.'],
    ['Пустая ячейка внутри ряда точек Т. 1..Т. N', 'Если точка недоступна, напишите «Н/Д» или «Нет доступа».'],
    ['Недопустимый Тип объекта', 'Выберите значение из выпадающего списка в столбце D.'],
  ]
  errorsList.forEach(([problem, fix], idx) => {
    const row = wsInfo.getRow(errStart + 1 + idx)
    row.values = [`${idx + 1}.`, problem, '', fix]
  })

  if (catalog.length > 0) {
    const catStart = errStart + 1 + errorsList.length + 2
    wsInfo.getCell(`A${catStart}`).value = 'ШТАТНЫЕ НАИМЕНОВАНИЯ ПУЛЬПОВОДОВ (ИМЕНА ЛИСТОВ ДАННЫХ)'
    wsInfo.getCell(`A${catStart}`).font = { bold: true, size: 11 }
    const catHead = wsInfo.getRow(catStart + 1)
    catHead.values = ['№', 'Имя листа (ПВ)', 'Группа', 'Участок', 'Диаметр, мм']
    catHead.font = { bold: true }
    catalog.forEach((p, idx) => {
      const row = wsInfo.getRow(catStart + 2 + idx)
      row.values = [idx + 1, p.name, p.default_group_code, p.section_description, p.diameter_mm]
    })
  }

  // ===== SHEET 2: ПВ 1 (SAMPLE DATA SHEET) =====
  const wsData = wb.addWorksheet('ПВ 1')
  const pointHeaders = Array.from({ length: 8 }, (_, i) => `Т. ${i + 1}`)
  const allHeaders = [...TEMPLATE_V2_REQUIRED_HEADERS, ...pointHeaders]

  const headerRow = wsData.getRow(1)
  headerRow.values = allHeaders
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E3A5F' },
    }
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
  })

  wsData.views = [{ state: 'frozen', ySplit: 1 }]
  wsData.columns = [
    { width: 9 },
    { width: 18 },
    { width: 14 },
    { width: 16 },
    { width: 19 },
    { width: 11 },
    { width: 14 },
    { width: 12 },
    { width: 12 },
    { width: 26 },
    { width: 24 },
    ...pointHeaders.map(() => ({ width: 9 })),
  ]

  // Sample rows (valid strict_v2 rows that round-trip with 0 skipped rows)
  const sampleRows: (string | number | null)[][] = [
    [
      1,
      '0 (Стена ПНС)',
      '1,0,1',
      'Труба',
      'К-1',
      11.2,
      '15.10.2027',
      '64.64600',
      '030.74200',
      '10.2020 М; 06.2023 Р',
      'Плановый замер',
      9.1,
      9.0,
      8.5,
      6.4,
      6.9,
      7.4,
      8.3,
      8.9,
    ],
    [
      1,
      '0 (Стена ПНС)',
      '1,0,2',
      'Угловая',
      'К-1',
      8.4,
      '15.10.2027',
      '64.64615',
      '030.74220',
      '06.2022 М',
      'Точка 4 закрыта опорой',
      10.8,
      9.5,
      8.1,
      'Н/Д',
      9.6,
      10.1,
      9.9,
      10.4,
    ],
    [
      1,
      '0 (Стена ПНС)',
      'Бандаж №1',
      'Бандаж',
      'К-1',
      0.17,
      null,
      null,
      null,
      null,
      'Муфтовое соединение',
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ],
  ]

  sampleRows.forEach((vals, idx) => {
    const row = wsData.getRow(2 + idx)
    row.values = vals
    // Keep coordinates formatted as text to preserve leading zeros
    row.getCell(8).numFmt = '@'
    row.getCell(9).numFmt = '@'
  })

  // Apply Excel Data Validation dropdowns for rows 2..500
  for (let r = 2; r <= 500; r += 1) {
    wsData.getCell(`D${r}`).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"Труба,Угловая,Переезд,Неизмеряемая,Бандаж"'],
    }
    wsData.getCell(`E${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"К-1,К-2,К-3"'],
    }
  }

  const out = await wb.xlsx.writeBuffer()
  return new Uint8Array(out as ArrayBuffer)
}
