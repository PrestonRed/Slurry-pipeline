import React from 'react'
import {
  AlertIconM,
  ArrowLeftRightIconM,
  ChartRiseIconM,
  ClockIconM,
  WarningIconM,
} from 'svs-react-ui/icons'
import type { MatrixKpiDto } from '@domain/types'

export type MatrixFilterKey =
  | 'all'
  | 'replace'
  | 'turn'
  | 'approaching'
  | 'deviation'
  | 'historical'

interface KpiCardGridProps {
  kpi: MatrixKpiDto
  activeFilter: MatrixFilterKey
  onToggleFilter: (next: MatrixFilterKey) => void
}

export const KpiCardGrid: React.FC<KpiCardGridProps> = ({
  kpi,
  activeFilter,
  onToggleFilter,
}) => {
  const denom = Math.max(1, kpi.total)

  const cards: {
    id: MatrixFilterKey
    label: string
    value: number
    tone: 'danger' | 'warning' | 'accent' | 'info' | 'success'
    icon: React.ReactNode
    delta: string
    foot: string
  }[] = [
    {
      id: 'replace',
      label: 'Требуется замена',
      value: kpi.replace,
      tone: 'danger',
      icon: <AlertIconM />,
      delta: `${Math.round((kpi.replace / denom) * 100)}% парка`,
      foot: 'Критический приоритет ТОиР',
    },
    {
      id: 'turn',
      label: 'Требуется разворот',
      value: kpi.turn,
      tone: 'warning',
      icon: <ArrowLeftRightIconM />,
      delta: `${Math.round((kpi.turn / denom) * 100)}% парка`,
      foot: 'Первичный разворот на 180°',
    },
    {
      id: 'approaching',
      label: 'Приближается ≤ 6 мес.',
      value: kpi.approaching,
      tone: 'accent',
      icon: <ClockIconM />,
      delta: 'Горизонт N',
      foot: 'Запланировать в ближайший ремонт',
    },
    {
      id: 'deviation',
      label: 'Отклонения от прогноза',
      value: kpi.deviation,
      tone: 'info',
      icon: <WarningIconM />,
      delta: 'Свыше порога',
      foot: 'Расхождение факта с прогнозом',
    },
    {
      id: 'historical',
      label: 'По истории замеров',
      value: kpi.historical,
      tone: 'success',
      icon: <ChartRiseIconM />,
      delta: `${Math.round((kpi.historical / denom) * 100)}% труб`,
      foot: 'Расчёт по ≥ 3 годам замеров',
    },
  ]

  return (
    <section className="kpi-grid-5" aria-label="Сводка состояния пульповодов">
      {cards.map((card) => {
        const pct = Math.min(100, Math.round((card.value / denom) * 100))
        const selected = activeFilter === card.id
        return (
          <button
            key={card.id}
            type="button"
            className={`kpi-card kpi-card--${card.tone}${selected ? ' kpi-card--selected' : ''}`}
            onClick={() => onToggleFilter(selected ? 'all' : card.id)}
            aria-pressed={selected}
          >
            <div className="kpi-card__top">
              <span className="kpi-card__label">{card.label}</span>
              <span className={`kpi-card__icon kpi-card__icon--${card.tone}`}>{card.icon}</span>
            </div>
            <div className="kpi-card__value-row">
              <span className={`kpi-card__value kpi-card__value--${card.tone}`}>{card.value}</span>
              <span className="kpi-card__delta">{card.delta}</span>
            </div>
            <div className="kpi-card__bar">
              <div
                className={`kpi-card__bar-fill kpi-card__bar-fill--${card.tone}`}
                style={{ width: `${Math.max(pct, card.value > 0 ? 12 : 0)}%` }}
              />
            </div>
            <span className="kpi-card__foot">
              {selected ? 'Активный фильтр · нажмите для сброса' : card.foot}
            </span>
          </button>
        )
      })}
    </section>
  )
}
