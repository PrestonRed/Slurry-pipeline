import React, { useState } from 'react'
import { Typography } from 'svs-react-ui'
import type { ForecastBucket } from './mockData'

interface ForecastChart24mProps {
  data: ForecastBucket[]
  isDark: boolean
}

export const ForecastChart24m: React.FC<ForecastChart24mProps> = ({ data, isDark }) => {
  const [activeIdx, setActiveIdx] = useState<number>(0)
  const maxVal = Math.max(
    10,
    ...data.map((b) => Math.max(b.turn_count, b.replace_count)),
  )
  const yMax = Math.ceil(maxVal / 5) * 5

  const width = 980
  const height = 210
  const padLeft = 36
  const padRight = 14
  const padTop = 18
  const padBottom = 42
  const innerW = width - padLeft - padRight
  const innerH = height - padTop - padBottom
  const slotW = innerW / data.length
  const barW = Math.max(6, Math.floor((slotW - 10) / 2))

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
  const active = data[activeIdx] ?? data[0]

  return (
    <div className="surface-panel field-stack" style={{ gap: 10 }}>
      <div className="toolbar-row">
        <div className="field-stack" style={{ gap: 2 }}>
          <Typography styleType="subtitle-1" weight="bold">
            Помесячный прогноз работ ТОиР на 24 месяца вперёд
          </Typography>
          <Typography styleType="caption-1">
            Количество труб по расчётному прогнозу ближайшего события (просроченные трубы включены в 1-й месяц)
          </Typography>
        </div>
        <div className="toolbar-group" style={{ gap: 14, fontSize: 12 }}>
          <span>
            <span className="legend-dot" style={{ background: '#d97706' }} />
            Разворот ({data.reduce((s, d) => s + d.turn_count, 0)} шт.)
          </span>
          <span>
            <span className="legend-dot" style={{ background: '#dc2626' }} />
            Замена ({data.reduce((s, d) => s + d.replace_count, 0)} шт.)
          </span>
        </div>
      </div>

      <div className="chart24-wrap">
        <svg
          width="100%"
          viewBox={`0 0 ${width} ${height}`}
          style={{ minWidth: 760, display: 'block' }}
          role="img"
          aria-label="Столбчатая диаграмма прогноза разворотов и замен на 24 месяца"
        >
          {gridLines.map((ratio) => {
            const y = padTop + innerH * (1 - ratio)
            const tickVal = Math.round(yMax * ratio)
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={isDark ? '#273043' : '#e5e7eb'}
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill={isDark ? '#94a3b8' : '#64748b'}
                >
                  {tickVal}
                </text>
              </g>
            )
          })}

          {data.map((bucket, idx) => {
            const x0 = padLeft + idx * slotW
            const hTurn = (bucket.turn_count / yMax) * innerH
            const hRepl = (bucket.replace_count / yMax) * innerH
            const isSelected = activeIdx === idx
            return (
              <g
                key={bucket.month_key}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              >
                <rect
                  x={x0 + 1}
                  y={padTop}
                  width={slotW - 2}
                  height={innerH}
                  rx="4"
                  fill={
                    isSelected
                      ? isDark
                        ? 'rgba(96, 165, 250, 0.14)'
                        : 'rgba(0, 65, 160, 0.07)'
                      : 'transparent'
                  }
                />
                <rect
                  x={x0 + 4}
                  y={padTop + innerH - hTurn}
                  width={barW}
                  height={Math.max(2, hTurn)}
                  rx="2.5"
                  fill="#d97706"
                />
                <rect
                  x={x0 + 4 + barW + 2}
                  y={padTop + innerH - hRepl}
                  width={barW}
                  height={Math.max(2, hRepl)}
                  rx="2.5"
                  fill="#dc2626"
                />
                {idx % 2 === 0 || isSelected ? (
                  <text
                    x={x0 + slotW / 2}
                    y={height - 14}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight={isSelected ? '700' : '500'}
                    fill={
                      isSelected
                        ? isDark
                          ? '#93c5fd'
                          : '#0041a0'
                        : isDark
                          ? '#94a3b8'
                          : '#475569'
                    }
                  >
                    {bucket.label}
                  </text>
                ) : null}
              </g>
            )
          })}
        </svg>
      </div>

      {active ? (
        <div className="chart24-tooltip">
          <span>
            Месяц <b>{active.label}</b>: Разворот — <b style={{ color: '#d97706' }}>{active.turn_count} труб</b> · Замена —{' '}
            <b style={{ color: '#dc2626' }}>{active.replace_count} труб</b>
            {active.overdue_included > 0
              ? ` (включая ${active.overdue_included} просроченных труб в текущем месяце)`
              : ''}
          </span>
          <span style={{ opacity: 0.72 }}>Наведите или кликните на любой столбец для детализации</span>
        </div>
      ) : null}
    </div>
  )
}
