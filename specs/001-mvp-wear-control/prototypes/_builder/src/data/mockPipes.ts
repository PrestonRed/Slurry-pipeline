export const PIPE_STATUS = {
  REPLACE: 'replace',
  TURN: 'turn',
  OPERATE: 'operate',
  NODATA: 'nodata',
} as const

export type PipeStatusKind = (typeof PIPE_STATUS)[keyof typeof PIPE_STATUS]

export interface PipeRecord {
  id: string
  pv: string
  line: string
  picket: string
  pilot: boolean
  label: string
  group: 'К-1' | 'К-2' | 'К-3'
  lengthM: number
  coords: string
  status: PipeStatusKind
  recommendation: string
  dueDate: string
  remainingMonths: number | null
  minThickness: number | null
  calcMode: string
  rateText: string
  isHistorical: boolean
  turnedBefore: boolean
  calcNote: string
  deviationText: string
  approaching: boolean
  isCorner: boolean
  isCrossing: boolean
  isBandage: boolean
  isMeasurable: boolean
  repairs: string[]
  measuredAt: string
  points: (number | null)[]
  origPoints: (number | null)[]
  editReasons: Record<number, string>
}

export const INITIAL_PIPES: PipeRecord[] = [
  {
    id: 'p1',
    pv: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 0 (Стена ПНС)',
    pilot: true,
    label: '1,0,1',
    group: 'К-1',
    lengthM: 7.2,
    coords: '64.64600, 30.74200',
    status: PIPE_STATUS.REPLACE,
    recommendation: 'Заменить трубу',
    dueDate: 'Просрочено',
    remainingMonths: 0,
    minThickness: 4.8,
    calcMode: 'По истории (МНК · 4 года)',
    rateText: '0,90 мм/год (МНК)',
    isHistorical: true,
    turnedBefore: true,
    calcNote: 'История до 06.2023 приведена к текущей ориентации (разворот 180°, Т.1 ↔ Т.5)',
    deviationText: 'Δ −1,9 мм (износ быстрее прогноза)',
    approaching: false,
    isCorner: false,
    isCrossing: false,
    isBandage: false,
    isMeasurable: true,
    repairs: ['окт.20 М', '06.23 Р'],
    measuredAt: '19.08.2025',
    points: [9.1, 9.0, 8.5, 4.8, 6.2, 7.1, 8.3, 8.9],
    origPoints: [9.1, 9.0, 8.5, 4.8, 6.2, 7.1, 8.3, 8.9],
    editReasons: {},
  },
  {
    id: 'p2',
    pv: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 0 (Стена ПНС)',
    pilot: true,
    label: '1,0,2',
    group: 'К-1',
    lengthM: 0.39,
    coords: '64.64600, 30.74226',
    status: PIPE_STATUS.TURN,
    recommendation: 'Перевернуть трубу',
    dueDate: '12.2026',
    remainingMonths: 0,
    minThickness: 5.7,
    calcMode: 'По нормативу (2 года замеров)',
    rateText: '4,50 × 1,0 = 4,50 мм/год',
    isHistorical: false,
    turnedBefore: false,
    calcNote: 'Недостаточно лет для МНК (менее 3 последовательных лет)',
    deviationText: '',
    approaching: false,
    isCorner: false,
    isCrossing: false,
    isBandage: false,
    isMeasurable: true,
    repairs: ['окт.20 М'],
    measuredAt: '19.08.2025',
    points: [10.8, 5.7, 8.1, 7.9, 9.6, 10.1, 9.9, 10.4],
    origPoints: [10.8, 5.7, 8.1, 7.9, 9.6, 10.1, 9.9, 10.4],
    editReasons: {},
  },
  {
    id: 'p3',
    pv: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 0 (Стена ПНС)',
    pilot: true,
    label: '1,0,3',
    group: 'К-1',
    lengthM: 8.4,
    coords: '64.64600, 30.74226',
    status: PIPE_STATUS.OPERATE,
    recommendation: 'Продолжить эксплуатацию',
    dueDate: '03.2027',
    remainingMonths: 3,
    minThickness: 6.9,
    calcMode: 'По нормативу (CR-2 + CR-5)',
    rateText: '4,5 × 1,4 (угл.) × 1,5 (бок) = 9,45 мм/год',
    isHistorical: false,
    turnedBefore: false,
    calcNote: 'Секторный профиль CR-2: верх/низ k=0, боковые секторы 3ч/9ч k=1,5',
    deviationText: '',
    approaching: true,
    isCorner: true,
    isCrossing: false,
    isBandage: false,
    isMeasurable: true,
    repairs: ['2022 М'],
    measuredAt: '19.08.2025',
    points: [12.4, 9.8, 6.9, 7.4, 11.9, 10.2, 7.2, 11.1],
    origPoints: [12.4, 9.8, 6.9, 7.4, 11.9, 10.2, 7.2, 11.1],
    editReasons: {},
  },
  {
    id: 'p4',
    pv: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 0 (Стена ПНС)',
    pilot: true,
    label: 'Бандаж (1,0)',
    group: 'К-1',
    lengthM: 0.17,
    coords: '—',
    status: PIPE_STATUS.NODATA,
    recommendation: 'Соединение (без замеров)',
    dueDate: '—',
    remainingMonths: null,
    minThickness: null,
    calcMode: 'Не рассчитывается',
    rateText: '—',
    isHistorical: false,
    turnedBefore: false,
    calcNote: 'Бандаж — соединение труб, толщинометрия не проводится',
    deviationText: '',
    approaching: false,
    isCorner: false,
    isCrossing: false,
    isBandage: true,
    isMeasurable: false,
    repairs: [],
    measuredAt: '—',
    points: [],
    origPoints: [],
    editReasons: {},
  },
  {
    id: 'p5',
    pv: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 1',
    pilot: true,
    label: '1,1,1',
    group: 'К-1',
    lengthM: 11.17,
    coords: '64.64500, 30.74231',
    status: PIPE_STATUS.REPLACE,
    recommendation: 'Заменить трубу (был разворот)',
    dueDate: 'Просрочено',
    remainingMonths: 0,
    minThickness: 5.3,
    calcMode: 'По истории (МНК · 3 года)',
    rateText: '1,35 мм/год (МНК)',
    isHistorical: true,
    turnedBefore: true,
    calcNote: 'Повторный разворот запрещён: зафиксирован разворот 06.23 Р',
    deviationText: 'Δ −1,7 мм (износ быстрее прогноза)',
    approaching: false,
    isCorner: false,
    isCrossing: false,
    isBandage: false,
    isMeasurable: true,
    repairs: ['сент.19 М', '06.23 Р'],
    measuredAt: '19.08.2025',
    points: [9.4, 8.9, 5.3, 6.1, 9.0, 8.7, 7.5, 8.8],
    origPoints: [9.4, 8.9, 5.3, 6.1, 9.0, 8.7, 7.5, 8.8],
    editReasons: {},
  },
  {
    id: 'p6',
    pv: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 1',
    pilot: true,
    label: '1,1,2 переезд',
    group: 'К-1',
    lengthM: 10.6,
    coords: '64.64480, 30.74230',
    status: PIPE_STATUS.OPERATE,
    recommendation: 'Продолжить (по периодичности)',
    dueDate: '06.2027',
    remainingMonths: 6,
    minThickness: null,
    calcMode: 'По периодичности (не измеряется)',
    rateText: '60 мес. от монтажа 06.2022',
    isHistorical: false,
    turnedBefore: false,
    calcNote: 'Неизмеряемая труба под переездом — расчёт всегда по FR-7.8',
    deviationText: '',
    approaching: false,
    isCorner: false,
    isCrossing: true,
    isBandage: false,
    isMeasurable: false,
    repairs: ['06.22 М'],
    measuredAt: '—',
    points: [],
    origPoints: [],
    editReasons: {},
  },
  {
    id: 'p7',
    pv: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 2',
    pilot: true,
    label: '1,2,1',
    group: 'К-1',
    lengthM: 11.2,
    coords: '64.64410, 30.74225',
    status: PIPE_STATUS.TURN,
    recommendation: 'Перевернуть трубу',
    dueDate: '01.2027',
    remainingMonths: 1,
    minThickness: 5.9,
    calcMode: 'По истории (МНК · 3 года)',
    rateText: '1,10 мм/год (МНК)',
    isHistorical: true,
    turnedBefore: false,
    calcNote: 'Достигнут порог разворота К-1 (≤ 6,0 мм), разворота ранее не было',
    deviationText: '',
    approaching: false,
    isCorner: false,
    isCrossing: false,
    isBandage: false,
    isMeasurable: true,
    repairs: ['2021 М'],
    measuredAt: '19.08.2025',
    points: [11.2, 9.4, 5.9, 7.1, 10.9, 10.2, 6.4, 10.5],
    origPoints: [11.2, 9.4, 5.9, 7.1, 10.9, 10.2, 6.4, 10.5],
    editReasons: {},
  },
  {
    id: 'p8',
    pv: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 3',
    pilot: true,
    label: '1,3,1',
    group: 'К-2',
    lengthM: 11.4,
    coords: '64.64350, 30.74220',
    status: PIPE_STATUS.OPERATE,
    recommendation: 'Продолжить эксплуатацию',
    dueDate: '02.2028',
    remainingMonths: 14,
    minThickness: 9.4,
    calcMode: 'По истории (МНК · 4 года)',
    rateText: '0,85 мм/год (МНК)',
    isHistorical: true,
    turnedBefore: false,
    calcNote: '',
    deviationText: '',
    approaching: false,
    isCorner: false,
    isCrossing: false,
    isBandage: false,
    isMeasurable: true,
    repairs: ['2020 М'],
    measuredAt: '19.08.2025',
    points: [11.5, 10.9, 9.4, 9.8, 11.3, 10.7, 9.6, 11.1],
    origPoints: [11.5, 10.9, 9.4, 9.8, 11.3, 10.7, 9.6, 11.1],
    editReasons: {},
  },
  {
    id: 'p9',
    pv: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 4',
    pilot: true,
    label: '1,4,1',
    group: 'К-1',
    lengthM: 10.9,
    coords: '64.64290, 30.74218',
    status: PIPE_STATUS.REPLACE,
    recommendation: 'Заменить (все точки Нет доступа)',
    dueDate: 'Срочно',
    remainingMonths: 0,
    minThickness: null,
    calcMode: 'Нет данных замера',
    rateText: 'Все точки «Нет доступа»',
    isHistorical: false,
    turnedBefore: false,
    calcNote: 'Правило FR-7.4 / A-9: при отсутствии доступа ко всем точкам рекомендована замена',
    deviationText: '',
    approaching: false,
    isCorner: false,
    isCrossing: false,
    isBandage: false,
    isMeasurable: true,
    repairs: ['2019 М'],
    measuredAt: '19.08.2025',
    points: [null, null, null, null, null, null, null, null],
    origPoints: [null, null, null, null, null, null, null, null],
    editReasons: {},
  },
  {
    id: 'p10',
    pv: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 5',
    pilot: true,
    label: '1,5,1',
    group: 'К-1',
    lengthM: 11.0,
    coords: '64.64220, 30.74210',
    status: PIPE_STATUS.OPERATE,
    recommendation: 'Продолжить эксплуатацию',
    dueDate: '02.2027',
    remainingMonths: 2,
    minThickness: 6.4,
    calcMode: 'По истории (МНК · 3 года)',
    rateText: '1,80 мм/год (МНК)',
    isHistorical: true,
    turnedBefore: false,
    calcNote: 'Угловая труба с достаточной историей — коэффициенты не дублируются (A-23f)',
    deviationText: '',
    approaching: true,
    isCorner: true,
    isCrossing: false,
    isBandage: false,
    isMeasurable: true,
    repairs: ['2021 М'],
    measuredAt: '19.08.2025',
    points: [11.0, 8.8, 6.4, 7.0, 10.5, 9.1, 6.8, 10.2],
    origPoints: [11.0, 8.8, 6.4, 7.0, 10.5, 9.1, 6.8, 10.2],
    editReasons: {},
  },
  {
    id: 'p11',
    pv: 'ПВ 1',
    line: 'Линия 1',
    picket: 'ПК 6',
    pilot: true,
    label: '1,6,1',
    group: 'К-2',
    lengthM: 11.3,
    coords: '64.64150, 30.74205',
    status: PIPE_STATUS.OPERATE,
    recommendation: 'Продолжить эксплуатацию',
    dueDate: '—',
    remainingMonths: 21,
    minThickness: 10.8,
    calcMode: 'По истории (утолщение → V = 0)',
    rateText: '0,00 мм/год',
    isHistorical: true,
    turnedBefore: false,
    calcNote: 'Предупреждение CR-6: по истории толщина не уменьшается; проверить замеры, замену или разворот',
    deviationText: '',
    approaching: false,
    isCorner: false,
    isCrossing: false,
    isBandage: false,
    isMeasurable: true,
    repairs: ['2022 М'],
    measuredAt: '19.08.2025',
    points: [11.2, 11.0, 10.8, 10.9, 11.1, 11.0, 10.8, 11.2],
    origPoints: [11.2, 11.0, 10.8, 10.9, 11.1, 11.0, 10.8, 11.2],
    editReasons: {},
  },
  {
    id: 'p12',
    pv: 'ПВ 2 распределительный',
    line: 'Линия 2',
    picket: 'ПК 12',
    pilot: false,
    label: '2,12,4',
    group: 'К-2',
    lengthM: 11.5,
    coords: '64.63800, 30.74010',
    status: PIPE_STATUS.TURN,
    recommendation: 'Перевернуть трубу',
    dueDate: '01.2027',
    remainingMonths: 1,
    minThickness: 4.9,
    calcMode: 'По нормативу (пропуск 2023 г.)',
    rateText: '4,50 мм/год',
    isHistorical: false,
    turnedBefore: false,
    calcNote: 'Замеры 2022, 2024, 2025 (пропущен 2023) → нормативный расчёт (A-23d)',
    deviationText: '',
    approaching: false,
    isCorner: false,
    isCrossing: false,
    isBandage: false,
    isMeasurable: true,
    repairs: ['2020 М'],
    measuredAt: '15.08.2025',
    points: [8.5, 7.2, 4.9, 5.8, 8.3, 7.9, 5.4, 8.0],
    origPoints: [8.5, 7.2, 4.9, 5.8, 8.3, 7.9, 5.4, 8.0],
    editReasons: {},
  },
]

export function statusRank(status: PipeStatusKind): number {
  if (status === PIPE_STATUS.REPLACE) return 0
  if (status === PIPE_STATUS.TURN) return 1
  if (status === PIPE_STATUS.OPERATE) return 2
  return 3
}

export function statusMeta(status: PipeStatusKind): {
  label: string
  tagStatus: 'error' | 'warning' | 'success' | 'neutral'
  badgeStatus: 'error' | 'warning' | 'success' | 'default'
} {
  if (status === PIPE_STATUS.REPLACE) {
    return { label: 'Замена', tagStatus: 'error', badgeStatus: 'error' }
  }
  if (status === PIPE_STATUS.TURN) {
    return { label: 'Разворот', tagStatus: 'warning', badgeStatus: 'warning' }
  }
  if (status === PIPE_STATUS.OPERATE) {
    return { label: 'Эксплуатация', tagStatus: 'success', badgeStatus: 'success' }
  }
  return { label: 'Нет данных', tagStatus: 'neutral', badgeStatus: 'default' }
}

export function recalculatePipe(pipe: PipeRecord): PipeRecord {
  if (pipe.isBandage || !pipe.isMeasurable) return pipe
  const valid = pipe.points.filter((v): v is number => v !== null)
  if (valid.length === 0) {
    return {
      ...pipe,
      minThickness: null,
      status: PIPE_STATUS.REPLACE,
      recommendation: 'Заменить (все точки Нет доступа)',
      remainingMonths: 0,
      dueDate: 'Срочно',
    }
  }
  const minT = Math.min(...valid)
  const tReplace = pipe.group === 'К-1' ? 5.0 : 4.0
  const tTurn = pipe.group === 'К-1' ? 6.0 : 5.0

  if (pipe.turnedBefore && minT <= tTurn) {
    return {
      ...pipe,
      minThickness: minT,
      status: PIPE_STATUS.REPLACE,
      recommendation: 'Заменить трубу (был разворот)',
      remainingMonths: 0,
      dueDate: 'Просрочено',
    }
  }
  if (minT <= tReplace) {
    return {
      ...pipe,
      minThickness: minT,
      status: PIPE_STATUS.REPLACE,
      recommendation: 'Заменить трубу',
      remainingMonths: 0,
      dueDate: 'Просрочено',
    }
  }
  if (minT <= tTurn) {
    return {
      ...pipe,
      minThickness: minT,
      status: PIPE_STATUS.TURN,
      recommendation: 'Перевернуть трубу',
      remainingMonths: 1,
      dueDate: '01.2027',
    }
  }
  const rem = Math.max(2, Math.floor((minT - tReplace) / 0.375))
  return {
    ...pipe,
    minThickness: minT,
    status: PIPE_STATUS.OPERATE,
    recommendation: 'Продолжить эксплуатацию',
    remainingMonths: rem,
    dueDate: rem <= 6 ? '04.2027' : '11.2027',
    approaching: rem <= 6,
  }
}

export interface RegulationPipelineSeed {
  id: string
  name: string
  diameterMm: 1220 | 325 | 273
  section: string
  defaultGroup: 'К-1' | 'К-2' | 'К-3'
  linesCount: number
}

export const REGULATION_PIPELINES: RegulationPipelineSeed[] = [
  { id: 'pv-1', name: 'ПВ 1', diameterMm: 1220, section: 'Магистральный от ПНС-1 (пилот ПК 0–6)', defaultGroup: 'К-1', linesCount: 1 },
  { id: 'pv-2', name: 'ПВ 2 распределительный', diameterMm: 1220, section: 'Распределительный участок дамбы', defaultGroup: 'К-2', linesCount: 2 },
  { id: 'pv-3', name: 'ПВ 3', diameterMm: 1220, section: 'Северная магистраль', defaultGroup: 'К-1', linesCount: 1 },
  { id: 'pv-4', name: 'ПВ 4', diameterMm: 1220, section: 'Северная магистраль', defaultGroup: 'К-1', linesCount: 1 },
  { id: 'pv-5', name: 'ПВ 5', diameterMm: 1220, section: 'Центральный участок', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-6', name: 'ПВ 6', diameterMm: 1220, section: 'Центральный участок', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-7', name: 'ПВ 7', diameterMm: 1220, section: 'Южная магистраль', defaultGroup: 'К-1', linesCount: 1 },
  { id: 'pv-8', name: 'ПВ 8', diameterMm: 1220, section: 'Южная магистраль', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-9', name: 'ПВ 9', diameterMm: 1220, section: 'Резервная ветка №1', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-10', name: 'ПВ 10', diameterMm: 1220, section: 'Резервная ветка №2', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-11', name: 'ПВ 11', diameterMm: 1220, section: 'Отвод к карте намыва 1', defaultGroup: 'К-3', linesCount: 1 },
  { id: 'pv-12', name: 'ПВ 12', diameterMm: 1220, section: 'Отвод к карте намыва 2 (консервация)', defaultGroup: 'К-3', linesCount: 1 },
  { id: 'pv-13', name: 'ПВ 13', diameterMm: 1220, section: 'Восточный коллектор', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-14', name: 'ПВ 14', diameterMm: 1220, section: 'Восточный коллектор', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-15', name: 'ПВ 15', diameterMm: 1220, section: 'Западный участок', defaultGroup: 'К-1', linesCount: 1 },
  { id: 'pv-16', name: 'ПВ 16', diameterMm: 1220, section: 'Западный участок', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-17', name: 'ПВ 17', diameterMm: 325, section: 'Вспомогательный выпуск №1', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-18', name: 'ПВ 18', diameterMm: 325, section: 'Вспомогательный выпуск №2', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-19', name: 'ПВ 19', diameterMm: 325, section: 'Обвязка ПНС-2', defaultGroup: 'К-1', linesCount: 1 },
  { id: 'pv-20', name: 'ПВ 20', diameterMm: 325, section: 'Сбросной участок', defaultGroup: 'К-3', linesCount: 1 },
  { id: 'pv-21', name: 'ПВ 21', diameterMm: 273, section: 'Дренажный контур Север', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-22', name: 'ПВ 22', diameterMm: 273, section: 'Дренажный контур Юг', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-23', name: 'ПВ 325 Север левый', diameterMm: 325, section: 'Намыв северной дамбы', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-24', name: 'ПВ 325 Север правый', diameterMm: 325, section: 'Намыв северной дамбы', defaultGroup: 'К-2', linesCount: 1 },
  { id: 'pv-25', name: 'ПВ 325 Юг правый', diameterMm: 325, section: 'Намыв южной дамбы', defaultGroup: 'К-2', linesCount: 1 },
]
