import React, { useState } from 'react'
import { Button, Tag, Tooltip, Typography } from 'svs-react-ui'
import { ChevronDownIconM, ChevronRightIconM } from 'svs-react-ui/icons'
import { formatMonthFullRu, type ForecastBucket } from './mockData'

interface ForecastChart24mProps {
  data: ForecastBucket[]
  selectedMonth: string | null
  selectedAction: 'replace' | 'turn' | null
  onSelectMonth: (monthKey: string | null, action?: 'replace' | 'turn' | null) => void
}

export const ForecastChart24m: React.FC<ForecastChart24mProps> = ({
  data,
  selectedMonth,
  selectedAction,
  onSelectMonth,
}) => {
  const [collapsed, setCollapsed] = useState(false)
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  const [showTurn, setShowTurn] = useState(true)
  const [showReplace, setShowReplace] = useState(true)
  const [hoverSeries, setHoverSeries] = useState<'turn' | 'replace' | null>(null)

  const totalTurn = data.reduce((s, d) => s + d.turn_count, 0)
  const totalReplace = data.reduce((s, d) => s + d.replace_count, 0)

  const maxVal = Math.max(
    4,
    ...data.map((b) =>
      Math.max(showTurn ? b.turn_count : 0, showReplace ? b.replace_count : 0),
    ),
  )
  const yMax = maxVal <= 5 ? 5 : Math.ceil(maxVal / 2) * 2
  const yTicks = [yMax, Math.round(yMax * 0.75), Math.round(yMax * 0.5), Math.round(yMax * 0.25), 0]

  const activeBucket =
    data.find((b) => b.month_key === (hoveredKey ?? selectedMonth)) ?? null

  if (collapsed) {
    return (
      <div className="surface-panel fchart-collapsed-bar">
        <div className="toolbar-group" style={{ gap: 10 }}>
          <Typography styleType="body-2" weight="semibold">
            Помесячный прогноз ТОиР (24 мес.)
          </Typography>
          <Tag.StatusTag status="warning" variant="outline" size="s" closable={false}>
            Разворот: {totalTurn}
          </Tag.StatusTag>
          <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
            Замена: {totalReplace}
          </Tag.StatusTag>
          {selectedMonth ? (
            <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
              Фильтр: {formatMonthFullRu(selectedMonth)}
            </Tag.StatusTag>
          ) : null}
        </div>
        <div className="toolbar-group" style={{ gap: 8 }}>
          {selectedMonth ? (
            <Button
              htmlType="button"
              styleType="link"
              size="s"
              onClick={() => onSelectMonth(null, null)}
            >
              Сбросить месяц
            </Button>
          ) : null}
          <Button
            htmlType="button"
            styleType="secondary"
            size="s"
            beforeContent={<ChevronRightIconM />}
            onClick={() => setCollapsed(false)}
          >
            Показать график
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="surface-panel fchart-card">
      <div className="toolbar-row">
        <div className="field-stack" style={{ gap: 2 }}>
          <Typography styleType="subtitle-2" weight="bold">
            Помесячный прогноз работ ТОиР на 24 месяца вперёд
          </Typography>
          <Typography styleType="caption-1">
            Наведите на месяц для детализации · кликните по месяцу, чтобы отфильтровать матрицу ниже
          </Typography>
        </div>

        <div className="toolbar-group" style={{ gap: 8 }}>
          <Tooltip
            placement="top"
            autoPosition
            appendToBody
            title="Серия «Разворот»"
            content="Наведите для подсветки серии на графике; кликните, чтобы скрыть или показать серию."
          >
            <button
              type="button"
              className={`fchart-legend-btn${!showTurn ? ' fchart-legend-btn--off' : ''}`}
              onMouseEnter={() => setHoverSeries('turn')}
              onMouseLeave={() => setHoverSeries(null)}
              onClick={() => setShowTurn((v) => !v)}
            >
              <span className="legend-dot" style={{ background: '#d97706' }} />
              Разворот ({totalTurn})
            </button>
          </Tooltip>

          <Tooltip
            placement="top"
            autoPosition
            appendToBody
            title="Серия «Замена»"
            content="Наведите для подсветки серии на графике; кликните, чтобы скрыть или показать серию."
          >
            <button
              type="button"
              className={`fchart-legend-btn${!showReplace ? ' fchart-legend-btn--off' : ''}`}
              onMouseEnter={() => setHoverSeries('replace')}
              onMouseLeave={() => setHoverSeries(null)}
              onClick={() => setShowReplace((v) => !v)}
            >
              <span className="legend-dot" style={{ background: '#dc2626' }} />
              Замена ({totalReplace})
            </button>
          </Tooltip>

          <Button
            htmlType="button"
            styleType="secondary"
            size="s"
            beforeContent={<ChevronDownIconM />}
            onClick={() => setCollapsed(true)}
          >
            Скрыть график
          </Button>
        </div>
      </div>

      <div className="fchart-scroll">
        <div className="fchart-body" role="group" aria-label="Помесячный прогноз на 24 месяца">
          <div className="fchart-yaxis" aria-hidden="true">
            {yTicks.map((t, i) => (
              <span key={i}>{t}</span>
            ))}
          </div>

          <div className="fchart-plot-wrap">
            <div className="fchart-gridlines" aria-hidden="true">
              {yTicks.map((_, i) => (
                <div key={i} className="fchart-gridline" />
              ))}
            </div>

            <div className="fchart-cols">
              {data.map((bucket) => {
                const isSelected = selectedMonth === bucket.month_key
                const isHovered = hoveredKey === bucket.month_key
                const hasAnyHover = hoveredKey !== null
                const isDim = (hasAnyHover && !isHovered && !isSelected) || (selectedMonth !== null && !isSelected && !isHovered)

                const turnPct = showTurn ? Math.round((bucket.turn_count / yMax) * 100) : 0
                const replPct = showReplace ? Math.round((bucket.replace_count / yMax) * 100) : 0

                const tooltipContent = (
                  <div className="field-stack" style={{ gap: 3 }}>
                    <span>
                      Разворот: <b>{bucket.turn_count} шт.</b>
                    </span>
                    <span>
                      Замена: <b>{bucket.replace_count} шт.</b>
                    </span>
                    {bucket.overdue_included > 0 ? (
                      <span>В т.ч. просрочено: {bucket.overdue_included} шт.</span>
                    ) : null}
                    <span style={{ opacity: 0.78 }}>
                      {isSelected ? 'Клик — снять фильтр месяца' : 'Клик — показать эти трубы в матрице'}
                    </span>
                  </div>
                )

                return (
                  <Tooltip
                    key={bucket.month_key}
                    placement="top"
                    autoPosition={false}
                    appendToBody
                    visible={hoveredKey === bucket.month_key}
                    mouseEnterDelay={0.05}
                    mouseLeaveDelay={0.05}
                    title={formatMonthFullRu(bucket.month_key)}
                    content={tooltipContent}
                  >
                    <button
                      type="button"
                      className={[
                        'fchart-col',
                        isSelected ? 'fchart-col--selected' : '',
                        isDim ? 'fchart-col--dim' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      aria-pressed={isSelected}
                      aria-label={`${formatMonthFullRu(bucket.month_key)}: разворот ${bucket.turn_count}, замена ${bucket.replace_count}`}
                      onMouseEnter={() => setHoveredKey(bucket.month_key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onClick={() =>
                        onSelectMonth(isSelected ? null : bucket.month_key, null)
                      }
                    >
                      <div className="fchart-bars-area">
                        {showTurn ? (
                          <div className="fchart-bar-wrap">
                            {bucket.turn_count > 0 ? (
                              <span className="fchart-bar-num" style={{ color: '#d97706' }}>
                                {bucket.turn_count}
                              </span>
                            ) : null}
                            <div
                              className={`fchart-bar fchart-bar--turn${hoverSeries === 'replace' ? ' fchart-bar--dim' : ''}`}
                              style={{
                                height: bucket.turn_count > 0 ? `${Math.max(8, turnPct)}%` : '2px',
                                opacity: bucket.turn_count > 0 ? undefined : 0.22,
                              }}
                            />
                          </div>
                        ) : null}

                        {showReplace ? (
                          <div className="fchart-bar-wrap">
                            {bucket.replace_count > 0 ? (
                              <span className="fchart-bar-num" style={{ color: '#dc2626' }}>
                                {bucket.replace_count}
                              </span>
                            ) : null}
                            <div
                              className={`fchart-bar fchart-bar--replace${hoverSeries === 'turn' ? ' fchart-bar--dim' : ''}`}
                              style={{
                                height: bucket.replace_count > 0 ? `${Math.max(8, replPct)}%` : '2px',
                                opacity: bucket.replace_count > 0 ? undefined : 0.22,
                              }}
                            />
                          </div>
                        ) : null}
                      </div>

                      <span className="fchart-xlabel">{bucket.label}</span>
                    </button>
                  </Tooltip>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="fchart-status-bar">
        {selectedMonth ? (
          <>
            <div className="toolbar-group" style={{ gap: 8 }}>
              <Tag.StatusTag status="edited" variant="filled" size="s" closable={false}>
                Выбран месяц: {formatMonthFullRu(selectedMonth)}
              </Tag.StatusTag>
              <span>
                Разворот: <b style={{ color: '#d97706' }}>{data.find((d) => d.month_key === selectedMonth)?.turn_count ?? 0}</b> · Замена:{' '}
                <b style={{ color: '#dc2626' }}>{data.find((d) => d.month_key === selectedMonth)?.replace_count ?? 0}</b>
              </span>
            </div>
            <div className="toolbar-group" style={{ gap: 6 }}>
              <Button
                htmlType="button"
                styleType={selectedAction === null ? 'primary' : 'secondary'}
                size="xs"
                onClick={() => onSelectMonth(selectedMonth, null)}
              >
                Все в месяце
              </Button>
              <Button
                htmlType="button"
                styleType={selectedAction === 'turn' ? 'primary' : 'secondary'}
                size="xs"
                onClick={() => onSelectMonth(selectedMonth, 'turn')}
              >
                Только разворот
              </Button>
              <Button
                htmlType="button"
                styleType={selectedAction === 'replace' ? 'primary' : 'secondary'}
                size="xs"
                onClick={() => onSelectMonth(selectedMonth, 'replace')}
              >
                Только замена
              </Button>
              <Button
                htmlType="button"
                styleType="link"
                size="xs"
                onClick={() => onSelectMonth(null, null)}
              >
                Сбросить
              </Button>
            </div>
          </>
        ) : activeBucket ? (
          <>
            <span>
              <b>{formatMonthFullRu(activeBucket.month_key)}</b>: Разворот —{' '}
              <b style={{ color: '#d97706' }}>{activeBucket.turn_count} шт.</b> · Замена —{' '}
              <b style={{ color: '#dc2626' }}>{activeBucket.replace_count} шт.</b>
              {activeBucket.overdue_included > 0
                ? ` (включая ${activeBucket.overdue_included} просроченных)`
                : ''}
            </span>
            <Typography styleType="caption-1">
              Кликните по столбцу, чтобы показать эти трубы в матрице ниже
            </Typography>
          </>
        ) : (
          <>
            <Typography styleType="caption-1">
              Кликните по любому месяцу на графике (например, <b>12.26</b>, <b>04.27</b>, <b>05.27</b>), чтобы отфильтровать таблицу ниже.
            </Typography>
            <Typography styleType="caption-1">
              Просроченные трубы автоматически суммируются в текущий месяц (<b>12.26</b>).
            </Typography>
          </>
        )}
      </div>
    </div>
  )
}
