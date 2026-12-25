import React from 'react'
import {
  AlertIconM,
  ArrowLeftRightIconM,
  ChartRiseIconM,
  CheckIconM,
  WarningIconM,
} from 'svs-react-ui/icons'
import type { MatrixFilterKey, MatrixKpiDto } from '@domain/types'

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
  const currentYear = new Date().getFullYear()

  return (
    <section className="kpi-grid-5" aria-label="Сводка состояния пульповодов">
      {/* 1. Требуется замена + В аварийном состоянии */}
      <button
        type="button"
        className={`kpi-card kpi-card--danger${activeFilter === 'replace' ? ' kpi-card--selected' : ''}`}
        onClick={() => onToggleFilter(activeFilter === 'replace' ? 'all' : 'replace')}
        aria-pressed={activeFilter === 'replace'}
      >
        <div className="kpi-card__top">
          <span className="kpi-card__label">Требуется замена</span>
          <span className="kpi-card__icon kpi-card__icon--danger">
            <AlertIconM />
          </span>
        </div>
        <div className="kpi-card__value-row">
          <span className="kpi-card__value kpi-card__value--danger">{kpi.replace_total}</span>
          <span className="kpi-card__foot">труб всего</span>
        </div>
        <div className="kpi-card__sub-row">
          <span>В аварийном состоянии:</span>
          <span className="kpi-card__sub-badge kpi-card__sub-badge--danger">
            {kpi.replace_emergency} шт.
          </span>
        </div>
      </button>

      {/* 2. Требуется разворот */}
      <button
        type="button"
        className={`kpi-card kpi-card--warning${activeFilter === 'turn' ? ' kpi-card--selected' : ''}`}
        onClick={() => onToggleFilter(activeFilter === 'turn' ? 'all' : 'turn')}
        aria-pressed={activeFilter === 'turn'}
      >
        <div className="kpi-card__top">
          <span className="kpi-card__label">Требуется разворот</span>
          <span className="kpi-card__icon kpi-card__icon--warning">
            <ArrowLeftRightIconM />
          </span>
        </div>
        <div className="kpi-card__value-row">
          <span className="kpi-card__value kpi-card__value--warning">{kpi.turn_total}</span>
          <span className="kpi-card__foot">труб всего</span>
        </div>
        <div className="kpi-card__foot">Первичный разворот на 180°</div>
      </button>

      {/* 3. Эксплуатация + ближайшие X мес. */}
      <button
        type="button"
        className={`kpi-card kpi-card--success${activeFilter === 'operate' ? ' kpi-card--selected' : ''}`}
        onClick={() => onToggleFilter(activeFilter === 'operate' ? 'all' : 'operate')}
        aria-pressed={activeFilter === 'operate'}
      >
        <div className="kpi-card__top">
          <span className="kpi-card__label">Эксплуатация</span>
          <span className="kpi-card__icon kpi-card__icon--success">
            <CheckIconM />
          </span>
        </div>
        <div className="kpi-card__value-row">
          <span className="kpi-card__value kpi-card__value--success">{kpi.operate_total}</span>
          <span className="kpi-card__foot">труб всего</span>
        </div>
        <div className="field-stack" style={{ gap: 2 }}>
          <div className="kpi-card__sub-row">
            <span>Замена в ближайшие {kpi.alert_horizon_label}:</span>
            <span className="kpi-card__sub-badge">{kpi.operate_approaching_replace}</span>
          </div>
          <div className="kpi-card__sub-row">
            <span>Разворот в ближайшие {kpi.alert_horizon_label}:</span>
            <span className="kpi-card__sub-badge">{kpi.operate_approaching_turn}</span>
          </div>
        </div>
      </button>

      {/* 4. Вероятность ошибки замеров + Отрицательная динамика */}
      <button
        type="button"
        className={`kpi-card kpi-card--purple${activeFilter === 'error' ? ' kpi-card--selected' : ''}`}
        onClick={() => onToggleFilter(activeFilter === 'error' ? 'all' : 'error')}
        aria-pressed={activeFilter === 'error'}
      >
        <div className="kpi-card__top">
          <span className="kpi-card__label">Вероятность ошибки замеров</span>
          <span className="kpi-card__icon kpi-card__icon--purple">
            <WarningIconM />
          </span>
        </div>
        <div className="kpi-card__value-row">
          <span className="kpi-card__value kpi-card__value--purple">
            {kpi.error_deviation_total}
          </span>
          <span className="kpi-card__foot">по порогам мм/%</span>
        </div>
        <div className="kpi-card__sub-row">
          <span>Отрицательная динамика (↑):</span>
          <span className="kpi-card__sub-badge kpi-card__sub-badge--purple">
            {kpi.error_negative_dynamics} шт.
          </span>
        </div>
      </button>

      {/* 5. Замеры в текущем году */}
      <button
        type="button"
        className={`kpi-card kpi-card--accent${activeFilter === 'coverage_missing' ? ' kpi-card--selected' : ''}`}
        onClick={() =>
          onToggleFilter(activeFilter === 'coverage_missing' ? 'all' : 'coverage_missing')
        }
        aria-pressed={activeFilter === 'coverage_missing'}
      >
        <div className="kpi-card__top">
          <span className="kpi-card__label">Замеры в {currentYear} году</span>
          <span className="kpi-card__icon kpi-card__icon--accent">
            <ChartRiseIconM />
          </span>
        </div>
        <div className="kpi-card__value-row">
          <span className="kpi-card__value kpi-card__value--accent">{kpi.coverage_pct}%</span>
          <span className="kpi-card__foot">
            {kpi.coverage_measured_this_year} из {kpi.coverage_measurable_total}
          </span>
        </div>
        <div className="kpi-card__foot">
          {activeFilter === 'coverage_missing'
            ? 'Показаны трубы без замера · сброс по клику'
            : 'Только измеряемые (без бандажей)'}
        </div>
      </button>
    </section>
  )
}
