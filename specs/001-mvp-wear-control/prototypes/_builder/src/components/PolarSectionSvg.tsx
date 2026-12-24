import React from 'react'
import type { PipeRecord } from '../data/mockPipes'

interface PolarSectionSvgProps {
  pipe: PipeRecord
  showSectors?: boolean
  size?: number
}

export const PolarSectionSvg: React.FC<PolarSectionSvgProps> = ({
  pipe,
  showSectors = true,
  size = 200,
}) => {
  const count = pipe.points.length || 8
  const cx = 100
  const cy = 100
  const radius = 72
  const tReplace = pipe.group === 'К-1' ? 5.0 : 4.0
  const tTurn = pipe.group === 'К-1' ? 6.0 : 5.0

  const coords = pipe.points.map((val, idx) => {
    const angleDeg = (idx + 0.5) * (360 / count)
    const rad = ((angleDeg - 90) * Math.PI) / 180
    const rVal = val === null ? radius * 0.9 : Math.max(8, Math.min(radius, (val / 12) * radius))
    return {
      idx,
      val,
      angleDeg,
      x: cx + Math.cos(rad) * rVal,
      y: cy + Math.sin(rad) * rVal,
      lx: cx + Math.cos(rad) * (radius + 14),
      ly: cy + Math.sin(rad) * (radius + 14) + 3,
    }
  })

  const polygonPoints = coords
    .filter((c) => c.val !== null)
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ')

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label={`Схема сечения трубы ${pipe.label} с угловым смещением CR-1`}
    >
      {showSectors ? (
        <>
          <path
            d={`M${cx},${cy} L${cx + radius * 0.707},${cy - radius * 0.707} A${radius},${radius} 0 0,1 ${cx + radius * 0.707},${cy + radius * 0.707} Z`}
            fill="rgba(231, 150, 0, 0.12)"
          />
          <path
            d={`M${cx},${cy} L${cx - radius * 0.707},${cy + radius * 0.707} A${radius},${radius} 0 0,1 ${cx - radius * 0.707},${cy - radius * 0.707} Z`}
            fill="rgba(231, 150, 0, 0.12)"
          />
        </>
      ) : null}
      <circle cx={cx} cy={cy} r={radius} fill="none" stroke="var(--core-blue-pastel-d9e0e8, #d9e0e8)" strokeWidth="1.5" />
      <circle
        cx={cx}
        cy={cy}
        r={(tReplace / 12) * radius}
        fill="none"
        stroke="var(--core-red-bf1d26, #bf1d26)"
        strokeDasharray="3 3"
        strokeWidth="1.2"
      />
      <circle
        cx={cx}
        cy={cy}
        r={(tTurn / 12) * radius}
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
          c.val === null
            ? '#909090'
            : c.val <= tReplace
              ? '#bf1d26'
              : c.val <= tTurn
                ? '#e79600'
                : '#0041a0'
        return (
          <g key={c.idx}>
            <circle cx={c.x} cy={c.y} r="3.8" fill={fill} stroke="#ffffff" strokeWidth="1" />
            <text x={c.lx} y={c.ly} textAnchor="middle" fontSize="9" fill="currentColor" opacity="0.75">
              Т.{c.idx + 1}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
