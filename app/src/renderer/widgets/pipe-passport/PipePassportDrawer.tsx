import React, { useEffect, useMemo, useState } from 'react'
import {
  Button,
  Checkbox,
  Divider,
  Drawer,
  InlineMessage,
  Modal,
  Selector,
  Table,
  Tabs,
  Tag,
  TextArea,
  Tooltip,
  Typography,
} from 'svs-react-ui'
import type { TabItem, TableColProps } from 'svs-react-ui'
import { DeleteIconM, PlusIconM } from 'svs-react-ui/icons'
import type {
  MeasurementPointDto,
  PipePassportDto,
  ProjectedPointDto,
} from '@domain/types'
import { PolarSectionSvg } from '@/entities/pipe/PolarSectionSvg'
import { AddMeasurementModal } from '@/features/edit-measurement/AddMeasurementModal'
import { EditPointModal } from '@/features/edit-measurement/EditPointModal'
import { PipeAttributesForm } from '@/features/edit-pipe-attributes/PipeAttributesForm'
import { slurryClient } from '@/shared/api/slurryClient'
import { formatDateRu, statusMeta } from '@/shared/lib/format'

interface PipePassportDrawerProps {
  passport: PipePassportDto | null
  canEdit: boolean
  isDark: boolean
  onClose: () => void
  onPassportChange: (next: PipePassportDto) => void
  onReloadMatrix: () => Promise<void>
}

export const PipePassportDrawer: React.FC<PipePassportDrawerProps> = ({
  passport,
  canEdit,
  isDark,
  onClose,
  onPassportChange,
  onReloadMatrix,
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'attributes'>('profile')
  const [viewMode, setViewMode] = useState<string>('forecast')
  const [editPoint, setEditPoint] = useState<MeasurementPointDto | null>(null)
  const [addMeasOpen, setAddMeasOpen] = useState(false)
  const [deleteMeasOpen, setDeleteMeasOpen] = useState(false)
  const [deleteMeasReason, setDeleteMeasReason] = useState('')
  const [mutating, setMutating] = useState(false)

  useEffect(() => {
    if (passport) {
      setActiveTab('profile')
      setViewMode(passport.projected_profile.points.length > 0 ? 'forecast' : String(passport.measurements[0]?.id ?? 'forecast'))
    }
  }, [passport?.pipe.id])

  const activeMeasurement = useMemo(() => {
    if (!passport || viewMode === 'forecast') return null
    const id = Number(viewMode)
    return passport.measurements.find((m) => m.id === id) ?? passport.measurements[0] ?? null
  }, [passport, viewMode])

  const viewSelectorItems = useMemo(() => {
    if (!passport) return []
    const items: { label: string; value: string }[] = []
    if (passport.projected_profile.points.length > 0) {
      items.push({
        label: `Прогноз на сегодня (${formatDateRu(passport.projected_profile.reference_date)})`,
        value: 'forecast',
      })
    }
    for (const m of passport.measurements) {
      items.push({
        label: `Замер ${formatDateRu(m.measured_at)} (${m.source === 'manual' ? 'ручной' : 'Excel'})`,
        value: String(m.id),
      })
    }
    return items
  }, [passport])

  const projectedCols: TableColProps<ProjectedPointDto>[] = [
    {
      name: 'point_index',
      title: 'Точка',
      width: 75,
      render: (v) => {
        const isLim = passport?.projected_profile.limiting_point_index === Number(v)
        return (
          <span style={{ fontWeight: isLim ? 700 : 500, color: isLim ? '#dc2626' : undefined }}>
            Т.{String(v)}
            {isLim ? ' ★' : ''}
          </span>
        )
      },
    },
    { name: 'angle_deg', title: 'Угол', width: 78, render: (v) => `${Number(v).toFixed(1)}°` },
    {
      name: 'fact_mm',
      title: 'Факт (посл. замер)',
      width: 135,
      render: (val) => (val === null ? 'Н/Д' : `${Number(val).toFixed(2)} мм`),
    },
    {
      name: 'rate_mm_per_year',
      title: 'Скорость V_i',
      width: 115,
      render: (v) => (v !== null ? `${Number(v).toFixed(2)} мм/год` : '—'),
    },
    {
      name: 'forecast_mm',
      title: 'Прогноз на сегодня',
      render: (val, r) => {
        if (val === null) {
          return (
            <Tag.StatusTag status="neutral" variant="outline" size="s" closable={false}>
              Нет доступа
            </Tag.StatusTag>
          )
        }
        const num = Number(val)
        const isLim = passport?.projected_profile.limiting_point_index === r.point_index
        return (
          <span style={{ fontWeight: 700, color: isLim ? '#dc2626' : undefined }}>
            {num.toFixed(2)} мм{isLim ? ' (лимитирующая)' : ''}
          </span>
        )
      },
    },
  ]

  const historicalCols: TableColProps<MeasurementPointDto>[] = [
    { name: 'point_index', title: 'Точка', width: 65, render: (v) => `Т.${String(v)}` },
    { name: 'angle_deg', title: 'Угол', width: 75, render: (v) => `${Number(v).toFixed(1)}°` },
    {
      name: 'thickness_mm',
      title: 'Толщина (факт)',
      width: 115,
      render: (val) =>
        val === null ? (
          <Tag.StatusTag status="neutral" variant="outline" size="s" closable={false}>
            Нет доступа
          </Tag.StatusTag>
        ) : (
          <b>{Number(val).toFixed(2)} мм</b>
        ),
    },
    {
      name: 'rate_mm_per_year',
      title: 'Скорость',
      width: 100,
      render: (v) => (v !== null ? `${Number(v).toFixed(2)} мм/г` : '—'),
    },
    {
      name: 'is_manual_edit',
      title: 'Источник',
      render: (_, r) =>
        r.is_manual_edit ? (
          <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
            Правка (было {r.imported_thickness_mm ?? 'Н/Д'}): {r.edit_reason ?? ''}
          </Tag.StatusTag>
        ) : (
          <Typography styleType="caption-1">Импорт Excel</Typography>
        ),
    },
    {
      name: 'id',
      title: '',
      width: 82,
      render: (_, r) =>
        canEdit ? (
          <Button htmlType="button" styleType="link" size="s" onClick={() => setEditPoint(r)}>
            Править
          </Button>
        ) : null,
    },
  ]

  return (
    <>
      <Drawer
        open={Boolean(passport)}
        onClose={onClose}
        placement="right"
        width={740}
        title={passport ? `Паспорт трубы ${passport.pipe.label}` : 'Паспорт трубы'}
      >
        {passport ? (
          <div className="field-stack" style={{ gap: 14 }}>
            <div className="toolbar-row">
              <Typography styleType="body-2">
                {passport.pipe.pipeline_name} → {passport.pipe.line_name} →{' '}
                {passport.pipe.picket_name}
              </Typography>
              <div className="flags-wrap">
                {passport.pipe.status.is_emergency ? (
                  <Tag.StatusTag status="error" variant="fill" size="m" closable={false}>
                    Аварийная (≤ {passport.thresholds.emergency_thickness_mm} мм)
                  </Tag.StatusTag>
                ) : null}
                <Tag.StatusTag
                  status={statusMeta(passport.pipe.status.status_code).tagStatus}
                  variant="outline"
                  size="m"
                  closable={false}
                >
                  {passport.pipe.status.recommendation}
                </Tag.StatusTag>
              </div>
            </div>

            <Tabs
              activeKey={activeTab}
              onChange={(k) => setActiveTab(String(k) as 'profile' | 'attributes')}
              size="s"
              items={
                [
                  { key: 'profile', label: 'Профиль и замеры' },
                  { key: 'attributes', label: 'Атрибуты и ремонты' },
                ] satisfies TabItem[]
              }
            />

            {activeTab === 'profile' ? (
              <div className="field-stack" style={{ gap: 12 }}>
                {passport.pipe.status.has_deviation ? (
                  <InlineMessage
                    status="error"
                    type="colorful"
                    closable={false}
                    text={`Отклонение от прогноза: ${passport.pipe.status.deviation_summary}`}
                  />
                ) : null}

                {passport.pipe.status.has_negative_dynamics ? (
                  <InlineMessage
                    status="warning"
                    type="colorful"
                    closable={false}
                    text="Отрицательная динамика износа (↑): в последнем замере толщина по одной из точек больше предыдущего замера — проверьте корректность протокола."
                  />
                ) : null}

                {passport.pipe.status.turn_aligned ? (
                  <InlineMessage
                    status="info"
                    type="colorful"
                    closable={false}
                    text="Замеры до разворота приведены к текущей ориентации со сдвигом на 180° без изменения исходных данных."
                  />
                ) : null}

                {passport.pipe.status.warnings.map((w, i) => (
                  <InlineMessage key={i} status="warning" type="colorful" closable={false} text={w} />
                ))}

                {/* Transparent Forecast vs Raw Measurement KPI cards (FR-046) */}
                <div className="meta-grid-3">
                  <div className="meta-cell">
                    <Typography styleType="caption-2">
                      Прогноз на {formatDateRu(passport.projected_profile.reference_date)}
                    </Typography>
                    <Typography styleType="subtitle-1" weight="bold">
                      {passport.projected_profile.projected_min_mm !== null
                        ? `${passport.projected_profile.projected_min_mm.toFixed(2)} мм`
                        : '—'}
                    </Typography>
                    {passport.projected_profile.limiting_point_index !== null ? (
                      <Typography styleType="caption-2">
                        Лимитирующая Т.{passport.projected_profile.limiting_point_index} (V=
                        {passport.projected_profile.limiting_point_rate?.toFixed(2) ?? '—'} мм/год)
                      </Typography>
                    ) : null}
                  </div>

                  <div className="meta-cell">
                    <Typography styleType="caption-2">
                      Факт (замер {formatDateRu(passport.projected_profile.last_measured_at)})
                    </Typography>
                    <Typography styleType="subtitle-1" weight="bold">
                      {passport.projected_profile.last_measured_min_mm !== null
                        ? `${passport.projected_profile.last_measured_min_mm.toFixed(2)} мм`
                        : '—'}
                    </Typography>
                    <Typography styleType="caption-2">
                      Мин. по последнему протоколу
                    </Typography>
                  </div>

                  <div className="meta-cell">
                    <Typography styleType="caption-2">Крайний срок ТОиР</Typography>
                    <Typography styleType="subtitle-1" weight="bold">
                      {passport.pipe.status.due_date}
                    </Typography>
                    <Typography styleType="caption-2">
                      {passport.pipe.group_code} · L={passport.pipe.length_m ?? '—'} м
                    </Typography>
                  </div>

                  <div className="meta-cell">
                    <Typography styleType="caption-2">Режим расчёта</Typography>
                    <Typography styleType="caption-1" weight="semibold">
                      {passport.pipe.status.calc_mode_label}
                    </Typography>
                  </div>

                  <div className="meta-cell">
                    <Typography styleType="caption-2">Скорость износа</Typography>
                    <Typography styleType="caption-1" weight="semibold">
                      {passport.pipe.status.effective_rate_text}
                    </Typography>
                  </div>

                  <div className="meta-cell">
                    <Tooltip
                      placement="top"
                      appendToBody
                      title="История замен и разворотов"
                      content="М — монтаж/замена трубы; Р — разворот на 180°; Р/П — разворот/перекладка."
                    >
                      <Typography styleType="caption-2" style={{ cursor: 'help' }}>
                        История замен и разворотов (М / Р) ⓘ
                      </Typography>
                    </Tooltip>
                    <Typography styleType="caption-1" weight="semibold">
                      {passport.repairs.map((r) => r.raw_date_label).join(' · ') || 'Нет'}
                    </Typography>
                  </div>
                </div>

                <Divider />

                <div className="toolbar-row">
                  <div className="toolbar-group" style={{ gap: 10 }}>
                    <Typography styleType="subtitle-1" weight="bold">
                      Точки сечения
                    </Typography>
                    {viewSelectorItems.length > 0 ? (
                      <Selector
                        size="s"
                        width={265}
                        value={viewMode}
                        items={viewSelectorItems}
                        onChange={(v) => setViewMode(String(v))}
                      />
                    ) : null}
                  </div>

                  {canEdit && passport.pipe.is_measurable && !passport.pipe.is_bandage ? (
                    <div className="toolbar-group" style={{ gap: 6 }}>
                      <Button
                        htmlType="button"
                        styleType="secondary"
                        size="s"
                        beforeContent={<PlusIconM />}
                        onClick={() => setAddMeasOpen(true)}
                      >
                        Замер вручную
                      </Button>
                      {activeMeasurement ? (
                        <Button
                          htmlType="button"
                          styleType="secondary"
                          size="s"
                          beforeContent={<DeleteIconM />}
                          onClick={() => {
                            setDeleteMeasReason('')
                            setDeleteMeasOpen(true)
                          }}
                        >
                          Удалить замер
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {viewMode === 'forecast' && passport.projected_profile.points.length > 0 ? (
                  <>
                    <div className="polar-layout">
                      <PolarSectionSvg
                        pipeLabel={passport.pipe.label}
                        points={passport.projected_profile.points.map((pt) => ({
                          point_index: pt.point_index,
                          angle_deg: pt.angle_deg,
                          value_mm: pt.forecast_mm,
                        }))}
                        thresholds={passport.thresholds}
                        limitingPointIndex={passport.projected_profile.limiting_point_index}
                      />
                      <div className="field-stack" style={{ gap: 6 }}>
                        <Typography styleType="subtitle-2" weight="bold">
                          Прогнозный профиль на {formatDateRu(passport.projected_profile.reference_date)}
                        </Typography>
                        <Typography styleType="body-2">
                          Аварийный порог: <b>{passport.thresholds.emergency_thickness_mm} мм</b> ·
                          Замена: <b>{passport.thresholds.replace_thickness_mm} мм</b> · Разворот:{' '}
                          <b>{passport.thresholds.turn_thickness_mm} мм</b>.
                        </Typography>
                        <Typography styleType="caption-1">
                          Для редактирования исходных точек переключите селектор выше на конкретную
                          дату исторического замера.
                        </Typography>
                      </div>
                    </div>
                    <div className="table-scroll-x">
                      <Table<ProjectedPointDto>
                        cols={projectedCols}
                        data={passport.projected_profile.points}
                        keyName="point_index"
                        hiddenHeader
                        hiddenFooter
                        size="s"
                        width="100%"
                      />
                    </div>
                  </>
                ) : activeMeasurement ? (
                  <>
                    <div className="polar-layout">
                      <PolarSectionSvg
                        pipeLabel={passport.pipe.label}
                        points={activeMeasurement.points.map((pt) => ({
                          point_index: pt.point_index,
                          angle_deg: pt.angle_deg,
                          value_mm: pt.thickness_mm,
                        }))}
                        thresholds={passport.thresholds}
                      />
                      <div className="field-stack" style={{ gap: 8 }}>
                        <Typography styleType="subtitle-2" weight="bold">
                          Исторический замер от {formatDateRu(activeMeasurement.measured_at)}
                        </Typography>
                        <Typography styleType="body-2">
                          Точек замера: <b>{activeMeasurement.points_count}</b> · Аварийный:{' '}
                          <b>{passport.thresholds.emergency_thickness_mm} мм</b> · Замена:{' '}
                          <b>{passport.thresholds.replace_thickness_mm} мм</b> · Разворот:{' '}
                          <b>{passport.thresholds.turn_thickness_mm} мм</b>.
                        </Typography>
                        {canEdit ? (
                          <Checkbox
                            checked={activeMeasurement.protect_from_import}
                            onChange={async (checked) => {
                              const updated = await slurryClient.toggleProtectMeasurement(
                                activeMeasurement.id,
                                checked,
                              )
                              onPassportChange(updated)
                            }}
                          >
                            Защитить этот замер от перезаписи импортом Excel
                          </Checkbox>
                        ) : null}
                      </div>
                    </div>

                    <div className="table-scroll-x">
                      <Table<MeasurementPointDto>
                        cols={historicalCols}
                        data={activeMeasurement.points}
                        keyName="id"
                        hiddenHeader
                        hiddenFooter
                        size="s"
                        width="100%"
                      />
                    </div>
                  </>
                ) : (
                  <InlineMessage
                    status="info"
                    type="default"
                    closable={false}
                    text="Замеры толщинометрии по данной трубе отсутствуют."
                  />
                )}
              </div>
            ) : (
              <PipeAttributesForm
                passport={passport}
                canEdit={canEdit}
                onUpdated={async (updated) => {
                  onPassportChange(updated)
                  await onReloadMatrix()
                }}
              />
            )}
          </div>
        ) : null}
      </Drawer>

      <EditPointModal
        open={Boolean(editPoint)}
        pipeLabel={passport?.pipe.label ?? ''}
        point={editPoint}
        saving={mutating}
        onClose={() => setEditPoint(null)}
        onSave={async (thicknessMm, reason) => {
          if (!activeMeasurement || !editPoint) return
          setMutating(true)
          try {
            const updated = await slurryClient.editPoint({
              measurement_id: activeMeasurement.id,
              point_index: editPoint.point_index,
              thickness_mm: thicknessMm,
              reason,
            })
            onPassportChange(updated)
            await onReloadMatrix()
          } finally {
            setMutating(false)
          }
        }}
      />

      <AddMeasurementModal
        open={addMeasOpen}
        pipeLabel={passport?.pipe.label ?? ''}
        defaultPointsCount={activeMeasurement?.points_count ?? 8}
        saving={mutating}
        onClose={() => setAddMeasOpen(false)}
        onSave={async (input) => {
          if (!passport) return
          setMutating(true)
          try {
            const updated = await slurryClient.addMeasurement({
              pipe_id: passport.pipe.id,
              ...input,
            })
            onPassportChange(updated)
            setViewMode('forecast')
            await onReloadMatrix()
          } finally {
            setMutating(false)
          }
        }}
      />

      <Modal
        open={deleteMeasOpen}
        onClose={() => setDeleteMeasOpen(false)}
        title={`Удалить замер от ${formatDateRu(activeMeasurement?.measured_at)}`}
        width={480}
        style={{
          background: isDark ? '#161c2c' : '#ffffff',
          color: isDark ? '#e2e8f0' : '#0f172a',
          borderRadius: 10,
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.32)',
        }}
        wrapperStyle={{ background: 'rgba(15, 23, 42, 0.52)' }}
        footer={
          <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
            <Button
              htmlType="button"
              styleType="secondary"
              size="m"
              onClick={() => setDeleteMeasOpen(false)}
            >
              Отмена
            </Button>
            <Button
              htmlType="button"
              styleType="primary"
              size="m"
              disabled={!deleteMeasReason.trim() || mutating}
              onClick={async () => {
                if (!activeMeasurement) return
                setMutating(true)
                try {
                  const updated = await slurryClient.deleteMeasurement(
                    activeMeasurement.id,
                    deleteMeasReason.trim(),
                  )
                  onPassportChange(updated)
                  setViewMode('forecast')
                  setDeleteMeasOpen(false)
                  await onReloadMatrix()
                } finally {
                  setMutating(false)
                }
              }}
            >
              Удалить и пересчитать
            </Button>
          </div>
        }
      >
        <div className="field-stack" style={{ gap: 12 }}>
          <InlineMessage
            status="warning"
            type="colorful"
            closable={false}
            text="После удаления замера состояние и прогноз по трубе будут немедленно пересчитаны."
          />
          <div className="modal-field">
            <span className="modal-field__label">Причина удаления (обязательно) *</span>
            <TextArea
              value={deleteMeasReason}
              placeholder="Например: ошибочно загружен дубль замера"
              onChange={(e) => setDeleteMeasReason(e.target.value)}
            />
          </div>
        </div>
      </Modal>
    </>
  )
}
