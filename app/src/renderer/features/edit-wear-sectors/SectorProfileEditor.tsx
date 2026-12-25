import React, { useMemo, useState } from 'react'
import { Button, InlineMessage, Input, InputNumber, Selector, Tag, Typography } from 'svs-react-ui'
import { DeleteIconM, PlusIconM } from 'svs-react-ui/icons'
import {
  computePointAngle,
  resolvePointFactor,
  validateSectorsCoverage,
} from '@domain/calcEngine'
import type {
  WearSectorPointOverrideDto,
  WearSectorProfileDto,
  WearSettingsDto,
} from '@domain/types'

interface SectorProfileEditorProps {
  sectors: WearSectorProfileDto[]
  pointOverrides: WearSectorPointOverrideDto[]
  availablePointCounts: number[]
  settings: WearSettingsDto
  baseRate: number
  canEdit: boolean
  onChangeSectors: (next: WearSectorProfileDto[]) => void
  onChangePointOverrides: (next: WearSectorPointOverrideDto[]) => void
}

const SECTOR_PALETTE = ['#16a34a', '#dc2626', '#2563eb', '#d97706', '#7c3aed', '#0891b2', '#be123c', '#059669']

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const span = ((endDeg - startDeg) % 360 + 360) % 360
  if (span < 0.01) return ''
  const clamped = Math.min(span, 359.5)
  const s = polarToCartesian(cx, cy, r, startDeg)
  const e = polarToCartesian(cx, cy, r, startDeg + clamped)
  const largeArc = clamped > 180 ? 1 : 0
  return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${e.x.toFixed(1)} ${e.y.toFixed(1)}`
}

export const SectorProfileEditor: React.FC<SectorProfileEditorProps> = ({
  sectors,
  pointOverrides,
  availablePointCounts,
  settings,
  baseRate,
  canEdit,
  onChangeSectors,
  onChangePointOverrides,
}) => {
  const [previewN, setPreviewN] = useState<number>(availablePointCounts[0] ?? 8)
  const [selectedPoint, setSelectedPoint] = useState<number | null>(1)

  const coverageError = useMemo(() => validateSectorsCoverage(sectors), [sectors])

  const pointsPreview = useMemo(() => {
    return Array.from({ length: previewN }, (_, idx) => {
      const pointIndex = idx + 1
      const angleDeg = computePointAngle(pointIndex, previewN, settings)
      const override = pointOverrides.find(
        (ov) => ov.points_count === previewN && ov.point_index === pointIndex,
      )
      const factor = resolvePointFactor(pointIndex, previewN, angleDeg, sectors, pointOverrides)
      return {
        pointIndex,
        angleDeg,
        factor,
        isOverridden: Boolean(override),
        effRate: Number((baseRate * factor).toFixed(2)),
      }
    })
  }, [previewN, settings, sectors, pointOverrides, baseRate])

  const activePointInfo =
    selectedPoint !== null
      ? pointsPreview.find((p) => p.pointIndex === selectedPoint) ?? pointsPreview[0]
      : null

  const applyPreset = (preset: 'standard4' | 'uniform1' | 'six60') => {
    if (preset === 'uniform1') {
      onChangeSectors([
        { id: 1, name: 'Вся окружность', start_deg: 0, end_deg: 360, factor: 1.0, sort_order: 1 },
      ])
    } else if (preset === 'six60') {
      onChangeSectors([
        { id: 1, name: 'Верх (0°–60°)', start_deg: 0, end_deg: 60, factor: 0.4, sort_order: 1 },
        { id: 2, name: 'Правый борт (60°–120°)', start_deg: 60, end_deg: 120, factor: 1.5, sort_order: 2 },
        { id: 3, name: 'Правый низ (120°–180°)', start_deg: 120, end_deg: 180, factor: 1.2, sort_order: 3 },
        { id: 4, name: 'Левый низ (180°–240°)', start_deg: 180, end_deg: 240, factor: 1.2, sort_order: 4 },
        { id: 5, name: 'Левый борт (240°–300°)', start_deg: 240, end_deg: 300, factor: 1.5, sort_order: 5 },
        { id: 6, name: 'Верх-лево (300°–360°)', start_deg: 300, end_deg: 360, factor: 0.4, sort_order: 6 },
      ])
    } else {
      onChangeSectors([
        { id: 1, name: 'Верх (315°–45°)', start_deg: 315, end_deg: 45, factor: 0.5, sort_order: 1 },
        { id: 2, name: 'Правый бок (45°–135°)', start_deg: 45, end_deg: 135, factor: 1.5, sort_order: 2 },
        { id: 3, name: 'Низ (135°–225°)', start_deg: 135, end_deg: 225, factor: 1.0, sort_order: 3 },
        { id: 4, name: 'Левый бок (225°–315°)', start_deg: 225, end_deg: 315, factor: 1.5, sort_order: 4 },
      ])
    }
  }

  const updateSector = (idx: number, patch: Partial<WearSectorProfileDto>) => {
    onChangeSectors(sectors.map((s, i) => (i === idx ? { ...s, ...patch } : s)))
  }

  const addSector = () => {
    const last = sectors[sectors.length - 1]
    const nextStart = last ? last.end_deg % 360 : 0
    const nextEnd = Math.min(360, nextStart + 45)
    onChangeSectors([
      ...sectors,
      {
        id: Date.now(),
        name: `Сектор ${sectors.length + 1}`,
        start_deg: nextStart,
        end_deg: nextEnd,
        factor: 1.0,
        sort_order: sectors.length + 1,
      },
    ])
  }

  const removeSector = (idx: number) => {
    onChangeSectors(sectors.filter((_, i) => i !== idx))
  }

  const setPointOverrideFactor = (pointIdx: number, factor: number | null) => {
    const filtered = pointOverrides.filter(
      (ov) => !(ov.points_count === previewN && ov.point_index === pointIdx),
    )
    if (factor === null) {
      onChangePointOverrides(filtered)
    } else {
      onChangePointOverrides([
        ...filtered,
        { points_count: previewN, point_index: pointIdx, factor },
      ])
    }
  }

  return (
    <div className="field-stack" style={{ gap: 12 }}>
      <div className="toolbar-row">
        <Typography styleType="subtitle-2" weight="bold">
          Произвольные угловые секторы (0°–360°)
        </Typography>
        {canEdit ? (
          <div className="toolbar-group" style={{ gap: 6 }}>
            <Button htmlType="button" styleType="secondary" size="xs" onClick={() => applyPreset('standard4')}>
              4 зоны
            </Button>
            <Button htmlType="button" styleType="secondary" size="xs" onClick={() => applyPreset('six60')}>
              6 зон (60°)
            </Button>
            <Button htmlType="button" styleType="secondary" size="xs" onClick={() => applyPreset('uniform1')}>
              Равномерно 1.0
            </Button>
            <Button
              htmlType="button"
              styleType="primary"
              size="xs"
              beforeContent={<PlusIconM />}
              onClick={addSector}
            >
              Сектор
            </Button>
          </div>
        ) : null}
      </div>

      {coverageError ? (
        <InlineMessage status="error" type="colorful" closable={false} text={coverageError} />
      ) : (
        <InlineMessage
          status="success"
          type="default"
          closable={false}
          text={`Окружность 0°–360° покрыта полностью без пересечений (секторов: ${sectors.length}).`}
        />
      )}

      <div className="field-stack" style={{ gap: 8 }}>
        {sectors.map((s, idx) => (
          <div
            key={s.id}
            style={{
              display: 'grid',
              gridTemplateColumns: '10px minmax(120px, 1.4fr) 82px 82px 84px 32px',
              gap: 8,
              alignItems: 'center',
            }}
          >
            <span
              style={{
                width: 10,
                height: 24,
                borderRadius: 4,
                background: SECTOR_PALETTE[idx % SECTOR_PALETTE.length],
              }}
            />
            <Input
              size="s"
              wrapperStyle={{ width: '100%' }}
              value={s.name}
              disabled={!canEdit}
              onChange={(e) => updateSector(idx, { name: e.target.value })}
            />
            <InputNumber
              size="s"
              wrapperStyle={{ width: '100%' }}
              value={s.start_deg}
              min={0}
              max={359}
              step={15}
              disabled={!canEdit}
              onChange={(v) => updateSector(idx, { start_deg: typeof v === 'number' ? v : 0 })}
            />
            <InputNumber
              size="s"
              wrapperStyle={{ width: '100%' }}
              value={s.end_deg}
              min={0}
              max={360}
              step={15}
              disabled={!canEdit}
              onChange={(v) => updateSector(idx, { end_deg: typeof v === 'number' ? v : 360 })}
            />
            <InputNumber
              size="s"
              wrapperStyle={{ width: '100%' }}
              value={s.factor}
              min={0}
              max={10}
              step={0.1}
              precision={2}
              disabled={!canEdit}
              onChange={(v) => updateSector(idx, { factor: typeof v === 'number' ? v : 1 })}
            />
            {canEdit && sectors.length > 1 ? (
              <Button
                htmlType="button"
                styleType="link"
                size="xs"
                aria-label={`Удалить сектор ${s.name}`}
                beforeContent={<DeleteIconM />}
                onClick={() => removeSector(idx)}
              />
            ) : (
              <span />
            )}
          </div>
        ))}
      </div>

      {/* Interactive Circular SVG Preview with variable N & click-on-point override */}
      <div className="sector-svg-wrap">
        <svg width="176" height="176" viewBox="0 0 180 180" aria-label="Интерактивный профиль точек сечения">
          <circle cx="90" cy="90" r="62" fill="none" stroke="#94a3b8" strokeWidth="10" strokeOpacity="0.2" />
          {sectors.map((s, idx) => {
            const pathD = describeArc(90, 90, 62, s.start_deg, s.end_deg)
            if (!pathD) return null
            return (
              <path
                key={s.id}
                d={pathD}
                fill="none"
                stroke={SECTOR_PALETTE[idx % SECTOR_PALETTE.length]}
                strokeWidth="10"
                strokeOpacity="0.72"
              />
            )
          })}
          <text x="90" y="14" textAnchor="middle" fontSize="9.5" fill="#64748b">
            12ч (0°)
          </text>
          {pointsPreview.map((pt) => {
            const pos = polarToCartesian(90, 90, 62, pt.angleDeg)
            const isSel = selectedPoint === pt.pointIndex
            return (
              <g
                key={pt.pointIndex}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedPoint(pt.pointIndex)}
              >
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={isSel ? 7 : pt.isOverridden ? 5.5 : 4.2}
                  fill={pt.isOverridden ? '#7c3aed' : isSel ? '#0041a0' : '#ffffff'}
                  stroke={isSel ? '#0041a0' : '#0f172a'}
                  strokeWidth={isSel ? 2.2 : 1.4}
                />
                {previewN <= 16 ? (
                  <text
                    x={polarToCartesian(90, 90, 79, pt.angleDeg).x}
                    y={polarToCartesian(90, 90, 79, pt.angleDeg).y + 3}
                    textAnchor="middle"
                    fontSize="8.5"
                    fill="currentColor"
                    opacity="0.8"
                  >
                    Т.{pt.pointIndex}
                  </text>
                ) : null}
              </g>
            )
          })}
          <text x="90" y="88" textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor">
            N = {previewN}
          </text>
          <text x="90" y="102" textAnchor="middle" fontSize="9" fill="#64748b">
            клик по точке
          </text>
        </svg>

        <div className="field-stack" style={{ gap: 8, flex: 1, minWidth: 210 }}>
          <div className="toolbar-group" style={{ gap: 8 }}>
            <Typography styleType="caption-1" weight="semibold">
              Сетка точек N:
            </Typography>
            <Selector
              size="s"
              width={110}
              value={String(previewN)}
              items={availablePointCounts.map((n) => ({ label: `N = ${n}`, value: String(n) }))}
              onChange={(v) => {
                setPreviewN(Number(v))
                setSelectedPoint(1)
              }}
            />
          </div>

          {activePointInfo ? (
            <div className="field-stack" style={{ gap: 6 }}>
              <div className="toolbar-group" style={{ gap: 6 }}>
                <Typography styleType="body-2" weight="bold">
                  Точка Т.{activePointInfo.pointIndex} ({activePointInfo.angleDeg.toFixed(1)}°)
                </Typography>
                <Tag.StatusTag
                  status={activePointInfo.isOverridden ? 'edited' : 'neutral'}
                  variant="outline"
                  size="s"
                  closable={false}
                >
                  {activePointInfo.isOverridden ? 'Индивидуальный k' : 'По сектору'}
                </Tag.StatusTag>
              </div>
              <Typography styleType="caption-1">
                Расчётная скорость при базе {baseRate.toFixed(2)} мм/год:{' '}
                <b>{activePointInfo.effRate.toFixed(2)} мм/год</b> (k={activePointInfo.factor.toFixed(2)})
              </Typography>
              {canEdit ? (
                <div className="toolbar-group" style={{ gap: 8 }}>
                  <div style={{ width: 110 }}>
                    <InputNumber
                      size="s"
                      wrapperStyle={{ width: '100%' }}
                      value={activePointInfo.factor}
                      min={0}
                      max={10}
                      step={0.1}
                      precision={2}
                      onChange={(v) => {
                        if (typeof v === 'number') {
                          setPointOverrideFactor(activePointInfo.pointIndex, v)
                        }
                      }}
                    />
                  </div>
                  {activePointInfo.isOverridden ? (
                    <Button
                      htmlType="button"
                      styleType="secondary"
                      size="xs"
                      onClick={() => setPointOverrideFactor(activePointInfo.pointIndex, null)}
                    >
                      Сбросить к сектору
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
