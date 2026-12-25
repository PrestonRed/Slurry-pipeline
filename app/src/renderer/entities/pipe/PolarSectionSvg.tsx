import React from 'react'
import type { CriticalityGroupDto } from '@domain/types'

export interface PolarPointInput {
  point_index: number
  angle_deg: number
  value_mm: number | null
}

interface PolarSectionSvgProps {
  pipeLabel: string
  points: PolarPointInput[]
  thresholds: CriticalityGroupDto
  limitingPointIndex?: number | null
  size?: number
}

export const PolarSectionSvg: React.FC<PolarSectionSvgProps> = ({
  pipeLabel,
  points,
  thresholds,
  limitingPointIndex = null,
  size = 210,
}) => {
  const cx = 105
  const cy = 112
  const radius = 70
  const maxRef = 14

  const coords = points.map((pt) => {
    const rad = ((pt.angle_deg - 90) * Math.PI) / 180
    const rVal =
      pt.value_mm === null
        ? radius * 0.88
        : Math.max(8, Math.min(radius, (pt.value_mm / maxRef) * radius))
    return {
      pt,
      x: cx + Math.cos(rad) * rVal,
      y: cy + Math.sin(rad) * rVal,
      lx: cx + Math.cos(rad) * (radius + 16),
      ly: cy + Math.sin(rad) * (radius + 16) + 3,
    }
  })

  const polygonPoints = coords
    .filter((c) => c.pt.value_mm !== null)
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ')

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 210 216"
      role="img"
      aria-label={`Схема сечения трубы ${pipeLabel}`}
    >
      <circle
        cx={cx}
        cy={cy}
        r={radius}
        fill="none"
        stroke="var(--core-blue-pastel-d9e0e8, #d9e0e8)"
        strokeWidth="1.5"
      />
      {/* Emergency threshold dashed ring */}
      <circle
        cx={cx}
        cy={cy}
        r={(thresholds.emergency_thickness_mm / maxRef) * radius}
        fill="none"
        stroke="#7f1d1d"
        strokeDasharray="2 2"
        strokeWidth="1.2"
      />
      {/* Replace threshold dashed ring */}
      <circle
        cx={cx}
        cy={cy}
        r={(thresholds.replace_thickness_mm / maxRef) * radius}
        fill="none"
        stroke="var(--core-red-bf1d26, #bf1d26)"
        strokeDasharray="3 3"
        strokeWidth="1.2"
      />
      {/* Turn threshold dashed ring */}
      <circle
        cx={cx}
        cy={cy}
        r={(thresholds.turn_thickness_mm / maxRef) * radius}
        fill="none"
        stroke="var(--core-orange-e79600, #e79600)"
        strokeDasharray="3 3"
        strokeWidth="1.1"
      />
      <line x1={cx} y1={34} x2={cx} y2={190} stroke="var(--core-gray-e9e9e9, #e9e9e9)" strokeWidth="1" />
      <line x1={27} y1={cy} x2={183} y2={cy} stroke="var(--core-gray-e9e9e9, #e9e9e9)" strokeWidth="1" />
      <text x={cx} y={14} textAnchor="middle" fontSize="9.5" fill="var(--core-gray-909090, #64748b)">
        12ч (0°)
      </text>
      {polygonPoints.split(' ').length > 2 ? (
        <polygon
          points={polygonPoints}
          fill="rgba(0, 65, 160, 0.14)"
          stroke="var(--core-blue-cobalt-0041a0, #0041a0)"
          strokeWidth="1.7"
        />
      ) : null}
      {coords.map((c) => {
        const isLimiting = limitingPointIndex !== null && c.pt.point_index === limitingPointIndex
        const fill =
          c.pt.value_mm === null
            ? '#909090'
            : c.pt.value_mm <= thresholds.emergency_thickness_mm
              ? '#7f1d1d'
              : c.pt.value_mm <= thresholds.replace_thickness_mm
                ? '#bf1d26'
                : c.pt.value_mm <= thresholds.turn_thickness_mm
                  ? '#e79600'
                  : '#0041a0'
        return (
          <g key={c.pt.point_index}>
            {isLimiting ? (
              <circle
                cx={c.x}
                cy={c.y}
                r="7.5"
                fill="none"
                stroke="#dc2626"
                strokeWidth="1.8"
                strokeDasharray="2 2"
              />
            ) : null}
            <circle
              cx={c.x}
              cy={c.y}
              r={isLimiting ? '4.8' : '3.8'}
              fill={fill}
              stroke="#ffffff"
              strokeWidth="1.1"
            />
            {points.length <= 16 ? (
              <text
                x={c.lx}
                y={c.ly}
                textAnchor="middle"
                fontSize="9"
                fontWeight={isLimiting ? '700' : '400'}
                fill={isLimiting ? '#dc2626' : 'currentColor'}
                opacity={isLimiting ? 1 : 0.78}
              >
                Т.{c.pt.point_index}
              </text>
            ) : null}
          </g>
        )
      })}
    </svg>
  )
}
