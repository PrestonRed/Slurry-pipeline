import React from 'react'
import type { CriticalityGroupDto, MeasurementPointDto } from '@domain/types'

interface PolarSectionSvgProps {
  pipeLabel: string
  points: MeasurementPointDto[]
  thresholds: CriticalityGroupDto
  size?: number
}

export const PolarSectionSvg: React.FC<PolarSectionSvgProps> = ({
  pipeLabel,
  points,
  thresholds,
  size = 200,
}) => {
  const cx = 100
  const cy = 100
  const radius = 72
  const maxRef = 14

  const coords = points.map((pt) => {
    const rad = ((pt.angle_deg - 90) * Math.PI) / 180
    const rVal =
      pt.thickness_mm === null
        ? radius * 0.9
        : Math.max(8, Math.min(radius, (pt.thickness_mm / maxRef) * radius))
    return {
      pt,
      x: cx + Math.cos(rad) * rVal,
      y: cy + Math.sin(rad) * rVal,
      lx: cx + Math.cos(rad) * (radius + 14),
      ly: cy + Math.sin(rad) * (radius + 14) + 3,
    }
  })

  const polygonPoints = coords
    .filter((c) => c.pt.thickness_mm !== null)
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ')

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label={`Схема сечения трубы ${pipeLabel}`}
    >
      <circle cx={cx} cy={cy} r={radius} fill="none" stroke="var(--core-blue-pastel-d9e0e8, #d9e0e8)" strokeWidth="1.5" />
      <circle
        cx={cx}
        cy={cy}
        r={(thresholds.replace_thickness_mm / maxRef) * radius}
        fill="none"
        stroke="var(--core-red-bf1d26, #bf1d26)"
        strokeDasharray="3 3"
        strokeWidth="1.2"
      />
      <circle
        cx={cx}
        cy={cy}
        r={(thresholds.turn_thickness_mm / maxRef) * radius}
        fill="none"
        stroke="var(--core-orange-e79600, #e79600)"
        strokeDasharray="3 3"
        strokeWidth="1.1"
      />
      <line x1={cx} y1={18} x2={cx} y2={182} stroke="var(--core-gray-e9e9e9, #e9e9e9)" strokeWidth="1" />
      <line x1={18} y1={cy} x2={182} y2={cy} stroke="var(--core-gray-e9e9e9, #e9e9e9)" strokeWidth="1" />
      <text x={cx} y={12} textAnchor="middle" fontSize="9.5" fill="var(--core-gray-909090, #909090)">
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
        const fill =
          c.pt.thickness_mm === null
            ? '#909090'
            : c.pt.thickness_mm <= thresholds.replace_thickness_mm
              ? '#bf1d26'
              : c.pt.thickness_mm <= thresholds.turn_thickness_mm
                ? '#e79600'
                : '#0041a0'
        return (
          <g key={c.pt.point_index}>
            <circle cx={c.x} cy={c.y} r="3.8" fill={fill} stroke="#ffffff" strokeWidth="1" />
            {points.length <= 16 ? (
              <text x={c.lx} y={c.ly} textAnchor="middle" fontSize="9" fill="currentColor" opacity="0.75">
                Т.{c.pt.point_index}
              </text>
            ) : null}
          </g>
        )
      })}
    </svg>
  )
}
