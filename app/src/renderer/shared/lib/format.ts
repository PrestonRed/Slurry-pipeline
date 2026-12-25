import { PIPE_STATUS, USER_ROLE, type PipeStatusCode, type UserRole } from '@domain/types'

const MONTHS_RU = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
]

export function formatDateRu(iso: string | null | undefined): string {
  if (!iso || iso === '—') return '—'
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return iso
  return `${match[3]}.${match[2]}.${match[1]}`
}

export function formatMonthFullRu(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number)
  if (!y || !m || m < 1 || m > 12) return monthKey
  return `${MONTHS_RU[m - 1]} ${y}`
}

export function formatShortMonthAxis(monthKey: string): string {
  const [y, m] = monthKey.split('-')
  if (!y || !m) return monthKey
  return `${m}.${y.slice(-2)}`
}

export function formatDateTimeRu(iso: string | null | undefined): string {
  if (!iso) return '—'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso
  const d = String(dt.getDate()).padStart(2, '0')
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const y = dt.getFullYear()
  const hh = String(dt.getHours()).padStart(2, '0')
  const mm = String(dt.getMinutes()).padStart(2, '0')
  return `${d}.${m}.${y} ${hh}:${mm}`
}

export function statusMeta(code: PipeStatusCode): {
  label: string
  tagStatus: 'error' | 'warning' | 'success' | 'neutral'
} {
  if (code === PIPE_STATUS.REPLACE) return { label: 'Замена', tagStatus: 'error' }
  if (code === PIPE_STATUS.TURN) return { label: 'Разворот', tagStatus: 'warning' }
  if (code === PIPE_STATUS.OPERATE) return { label: 'Эксплуатация', tagStatus: 'success' }
  return { label: 'Нет данных', tagStatus: 'neutral' }
}

export function roleLabelRu(role: UserRole): string {
  if (role === USER_ROLE.ADMIN) return 'Администратор'
  if (role === USER_ROLE.EDITOR) return 'Редактор'
  return 'Просмотр (только чтение)'
}
