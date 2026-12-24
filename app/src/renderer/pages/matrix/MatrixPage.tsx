import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Button,
  Checkbox,
  Divider,
  Drawer,
  EmptyContent,
  InlineMessage,
  InputSearch,
  Modal,
  Selector,
  Skeleton,
  Table,
  Tabs,
  Tag,
  TextArea,
  Typography,
} from 'svs-react-ui'
import type { TabItem, TableColProps } from 'svs-react-ui'
import {
  ChevronDownIconM,
  ChevronRightIconM,
  DeleteIconM,
  PencilIconM,
  PlusIconM,
} from 'svs-react-ui/icons'
import type {
  MatrixOverviewDto,
  MeasurementPointDto,
  PipePassportDto,
  PipeStatusCode,
  PipeSummaryDto,
} from '@domain/types'
import { KpiCardGrid, type MatrixFilterKey } from '@/entities/matrix/KpiCardGrid'
import { PolarSectionSvg } from '@/entities/pipe/PolarSectionSvg'
import { AddMeasurementModal } from '@/features/edit-measurement/AddMeasurementModal'
import { EditPointModal } from '@/features/edit-measurement/EditPointModal'
import { HierarchyObjectModal } from '@/features/manage-equipment/HierarchyObjectModal'
import { slurryClient } from '@/shared/api/slurryClient'
import { formatDateRu, statusMeta } from '@/shared/lib/format'

interface MatrixPageProps {
  canEdit: boolean
}

interface FlatTreeRow {
  id: string
  level: 0 | 1 | 2 | 3
  label: string
  subtitle?: string
  minThickness: number | null
  remainingMonths: number | null
  dueDate: string
  status: PipeStatusCode
  replaceCount: number
  turnCount: number
  hasChildren: boolean
  isExpanded: boolean
  pipe?: PipeSummaryDto
}

export const MatrixPage: React.FC<MatrixPageProps> = ({ canEdit }) => {
  const [overview, setOverview] = useState<MatrixOverviewDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filter, setFilter] = useState<MatrixFilterKey>('all')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<'criticality' | 'name'>('criticality')
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())
  const [initializedExpand, setInitializedExpand] = useState(false)

  const [passport, setPassport] = useState<PipePassportDto | null>(null)
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<number | null>(null)
  const [editPoint, setEditPoint] = useState<MeasurementPointDto | null>(null)
  const [addMeasOpen, setAddMeasOpen] = useState(false)
  const [deleteMeasReason, setDeleteMeasReason] = useState('')
  const [deleteMeasOpen, setDeleteMeasOpen] = useState(false)
  const [mutating, setMutating] = useState(false)

  const [hierarchyModal, setHierarchyModal] = useState<{
    open: boolean
    mode: 'add' | 'edit'
    editingPipe?: PipeSummaryDto | null
  }>({ open: false, mode: 'add' })

  const loadMatrix = useCallback(async () => {
    setError('')
    try {
      const data = await slurryClient.getMatrixOverview({ filter, search, sort_by: sortBy })
      setOverview(data)
      if (!initializedExpand && data.pipelines.length > 0) {
        const firstPv = data.pipelines[0]
        const initial = new Set<string>([`pv-${firstPv.id}`])
        const firstLine = firstPv.lines[0]
        if (firstLine) {
          initial.add(`line-${firstLine.id}`)
          firstLine.pickets.slice(0, 3).forEach((pk) => initial.add(`pk-${pk.id}`))
        }
        setExpandedIds(initial)
        setInitializedExpand(true)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить матрицу состояния.')
    } finally {
      setLoading(false)
    }
  }, [filter, search, sortBy, initializedExpand])

  useEffect(() => {
    void loadMatrix()
  }, [loadMatrix])

  const openPassport = async (pipeId: number) => {
    try {
      const data = await slurryClient.getPipePassport(pipeId)
      setPassport(data)
      setSelectedMeasurementId(data.measurements[0]?.id ?? null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось открыть паспорт трубы.')
    }
  }

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const flatRows = useMemo<FlatTreeRow[]>(() => {
    if (!overview) return []
    const rows: FlatTreeRow[] = []
    for (const pv of overview.pipelines) {
      const pvKey = `pv-${pv.id}`
      const pvOpen = expandedIds.has(pvKey)
      rows.push({
        id: pvKey,
        level: 0,
        label: pv.name,
        subtitle: `Труб: ${pv.pipes_count}`,
        minThickness: pv.min_thickness_mm,
        remainingMonths: pv.remaining_months,
        dueDate: pv.replace_count > 0 ? 'Срочно' : 'По плану',
        status: pv.status_code,
        replaceCount: pv.replace_count,
        turnCount: pv.turn_count,
        hasChildren: pv.lines.length > 0,
        isExpanded: pvOpen,
      })
      if (!pvOpen) continue

      for (const ln of pv.lines) {
        const lnKey = `line-${ln.id}`
        const lnOpen = expandedIds.has(lnKey)
        rows.push({
          id: lnKey,
          level: 1,
          label: ln.name,
          subtitle: `Труб: ${ln.pipes_count}`,
          minThickness: ln.min_thickness_mm,
          remainingMonths: ln.remaining_months,
          dueDate: ln.replace_count > 0 ? 'Срочно' : 'По плану',
          status: ln.status_code,
          replaceCount: ln.replace_count,
          turnCount: ln.turn_count,
          hasChildren: ln.pickets.length > 0,
          isExpanded: lnOpen,
        })
        if (!lnOpen) continue

        for (const pk of ln.pickets) {
          const pkKey = `pk-${pk.id}`
          const pkOpen = expandedIds.has(pkKey)
          rows.push({
            id: pkKey,
            level: 2,
            label: pk.name,
            subtitle: `Труб: ${pk.pipes.length}`,
            minThickness: pk.min_thickness_mm,
            remainingMonths: pk.remaining_months,
            dueDate: pk.replace_count > 0 ? 'Срочно' : 'По плану',
            status: pk.status_code,
            replaceCount: pk.replace_count,
            turnCount: pk.turn_count,
            hasChildren: pk.pipes.length > 0,
            isExpanded: pkOpen,
          })
          if (!pkOpen) continue

          for (const pipe of pk.pipes) {
            rows.push({
              id: `pipe-${pipe.id}`,
              level: 3,
              label: `Труба ${pipe.label}`,
              subtitle: pipe.status.calc_mode_label,
              minThickness: pipe.status.min_thickness_mm,
              remainingMonths: pipe.status.remaining_months,
              dueDate: pipe.status.due_date,
              status: pipe.status.status_code,
              replaceCount: pipe.status.status_code === 'replace' ? 1 : 0,
              turnCount: pipe.status.status_code === 'turn' ? 1 : 0,
              hasChildren: false,
              isExpanded: false,
              pipe,
            })
          }
        }
      }
    }
    return rows
  }, [overview, expandedIds])

  const activeMeasurement = useMemo(() => {
    if (!passport || passport.measurements.length === 0) return null
    return (
      passport.measurements.find((m) => m.id === selectedMeasurementId) ?? passport.measurements[0]
    )
  }, [passport, selectedMeasurementId])

  const cols: TableColProps<FlatTreeRow>[] = [
    {
      name: 'label',
      title: 'Пульповод → Линия → Пикет → Труба',
      width: 270,
      render: (_, row) => (
        <div style={{ paddingLeft: row.level * 18, display: 'flex', alignItems: 'center', gap: 6 }}>
          {row.hasChildren ? (
            <Button
              htmlType="button"
              styleType="link"
              size="xs"
              aria-label={row.isExpanded ? `Свернуть ${row.label}` : `Развернуть ${row.label}`}
              beforeContent={row.isExpanded ? <ChevronDownIconM /> : <ChevronRightIconM />}
              onClick={() => toggleExpand(row.id)}
            />
          ) : (
            <span style={{ width: 20, display: 'inline-block', flexShrink: 0 }} />
          )}
          <div className="field-stack" style={{ gap: 2, minWidth: 0 }}>
            <Typography styleType="body-2" weight={row.level < 3 ? 'semibold' : 'regular'}>
              {row.label}
            </Typography>
            {row.subtitle ? <Typography styleType="caption-2">{row.subtitle}</Typography> : null}
          </div>
        </div>
      ),
    },
    {
      name: 'status',
      title: 'Статус',
      width: 165,
      render: (_, row) => {
        const meta = statusMeta(row.status)
        return (
          <div className="flags-wrap">
            <Tag.StatusTag status={meta.tagStatus} variant="outline" size="s" closable={false}>
              {meta.label}
            </Tag.StatusTag>
            {row.pipe?.status.has_deviation ? (
              <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
                Отклонение
              </Tag.StatusTag>
            ) : null}
            {row.pipe?.status.is_approaching ? (
              <Tag.StatusTag status="warning" variant="outline" size="s" closable={false}>
                ≤ 6 мес.
              </Tag.StatusTag>
            ) : null}
          </div>
        )
      },
    },
    {
      name: 'minThickness',
      title: 'Мин. толщ.',
      width: 95,
      render: (val) => (val !== null ? `${Number(val).toFixed(1)} мм` : '—'),
    },
    {
      name: 'remainingMonths',
      title: 'Остаток',
      width: 85,
      render: (val) => (val !== null ? `${String(val)} мес.` : '—'),
    },
    { name: 'dueDate', title: 'Срок ТОиР', width: 98 },
    {
      name: 'replaceCount',
      title: 'Зам. / Разв.',
      width: 90,
      render: (_, row) => (
        <Typography styleType="caption-1">
          <b>{row.replaceCount}</b> / <b>{row.turnCount}</b>
        </Typography>
      ),
    },
    {
      name: 'id',
      title: 'Действия',
      width: 122,
      render: (_, row) =>
        row.pipe ? (
          <div className="toolbar-group" style={{ gap: 2, flexWrap: 'nowrap' }}>
            <Button
              htmlType="button"
              styleType="link"
              size="s"
              onClick={() => void openPassport(row.pipe!.id)}
            >
              Паспорт
            </Button>
            {canEdit ? (
              <Button
                htmlType="button"
                styleType="link"
                size="xs"
                aria-label={`Редактировать трубу ${row.pipe.label}`}
                beforeContent={<PencilIconM />}
                onClick={() =>
                  setHierarchyModal({ open: true, mode: 'edit', editingPipe: row.pipe })
                }
              />
            ) : null}
          </div>
        ) : (
          <Button htmlType="button" styleType="link" size="s" onClick={() => toggleExpand(row.id)}>
            {row.isExpanded ? 'Свернуть' : 'Раскрыть'}
          </Button>
        ),
    },
  ]

  const pointCols: TableColProps<MeasurementPointDto>[] = [
    { name: 'point_index', title: 'Точка', width: 65, render: (v) => `Т.${String(v)}` },
    { name: 'angle_deg', title: 'Угол', width: 80, render: (v) => `${Number(v).toFixed(1)}°` },
    {
      name: 'thickness_mm',
      title: 'Толщина',
      width: 110,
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

  const kpi = overview?.kpi ?? {
    total: 0,
    replace: 0,
    turn: 0,
    approaching: 0,
    deviation: 0,
    historical: 0,
  }

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}

      <KpiCardGrid kpi={kpi} activeFilter={filter} onToggleFilter={setFilter} />

      <section className="surface-panel surface-panel--flush">
        <div className="status-tabs">
          <div className="status-tabs__scroll">
            <Tabs
              activeKey={filter}
              onChange={(k) => setFilter(String(k) as MatrixFilterKey)}
              size="s"
              className="status-tabs__control"
              items={
                [
                  { key: 'all', label: `Все (${kpi.total})` },
                  { key: 'replace', label: `Замена (${kpi.replace})` },
                  { key: 'turn', label: `Разворот (${kpi.turn})` },
                  { key: 'approaching', label: `Приближается (${kpi.approaching})` },
                  { key: 'deviation', label: `Отклонения (${kpi.deviation})` },
                  { key: 'historical', label: `По истории (${kpi.historical})` },
                ] satisfies TabItem[]
              }
            />
          </div>
        </div>

        <div style={{ padding: 16 }} className="field-stack">
          <div className="toolbar-row">
            <div className="toolbar-group" style={{ gap: 12 }}>
              <div style={{ width: 250, maxWidth: '100%' }}>
                <InputSearch
                  size="m"
                  value={search}
                  placeholder="Поиск ПВ, пикета, трубы..."
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Selector
                width={240}
                size="m"
                value={sortBy}
                items={[
                  { label: 'Сортировка: по критичности', value: 'criticality' },
                  { label: 'Сортировка: по названию', value: 'name' },
                ]}
                onChange={(v) => setSortBy(String(v) as 'criticality' | 'name')}
              />
            </div>

            {canEdit ? (
              <Button
                htmlType="button"
                styleType="primary"
                size="m"
                beforeContent={<PlusIconM />}
                onClick={() => setHierarchyModal({ open: true, mode: 'add' })}
              >
                Добавить объект
              </Button>
            ) : null}
          </div>

          {loading ? (
            <div style={{ padding: '12px 0' }}>
              <Skeleton heading paragraph={{ rows: 5 }} />
            </div>
          ) : flatRows.length === 0 ? (
            <EmptyContent
              title="По выбранным условиям трубы не найдены"
              description="Сбросьте фильтр, уточните строку поиска или загрузите файл замеров Excel."
              afterContent={
                <Button
                  htmlType="button"
                  styleType="primary"
                  size="m"
                  onClick={() => {
                    setFilter('all')
                    setSearch('')
                  }}
                >
                  Сбросить фильтры
                </Button>
              }
            />
          ) : (
            <div className="table-scroll-x">
              <Table<FlatTreeRow>
                cols={cols}
                data={flatRows}
                keyName="id"
                hiddenHeader
                hiddenFooter
                size="s"
                width="100%"
              />
            </div>
          )}
        </div>
      </section>

      {/* Паспорт трубы */}
      <Drawer
        open={Boolean(passport)}
        onClose={() => setPassport(null)}
        placement="right"
        width={700}
        title={passport ? `Паспорт трубы ${passport.pipe.label}` : 'Паспорт трубы'}
      >
        {passport ? (
          <div className="field-stack" style={{ gap: 14 }}>
            <div className="toolbar-row">
              <Typography styleType="body-2">
                {passport.pipe.pipeline_name} → {passport.pipe.line_name} → {passport.pipe.picket_name}
              </Typography>
              <div className="toolbar-group" style={{ gap: 6 }}>
                <Tag.StatusTag
                  status={statusMeta(passport.pipe.status.status_code).tagStatus}
                  variant="outline"
                  size="m"
                  closable={false}
                >
                  {passport.pipe.status.recommendation}
                </Tag.StatusTag>
                {canEdit ? (
                  <Button
                    htmlType="button"
                    styleType="secondary"
                    size="s"
                    beforeContent={<PencilIconM />}
                    onClick={() =>
                      setHierarchyModal({ open: true, mode: 'edit', editingPipe: passport.pipe })
                    }
                  >
                    Атрибуты
                  </Button>
                ) : null}
              </div>
            </div>

            {passport.pipe.status.has_deviation ? (
              <InlineMessage
                status="error"
                type="colorful"
                closable={false}
                text={`Отклонение от прогноза: ${passport.pipe.status.deviation_summary}`}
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

            <div className="meta-grid-3">
              <div className="meta-cell">
                <Typography styleType="caption-2">Мин. толщина</Typography>
                <Typography styleType="subtitle-1" weight="bold">
                  {passport.pipe.status.min_thickness_mm !== null
                    ? `${passport.pipe.status.min_thickness_mm.toFixed(2)} мм`
                    : '—'}
                </Typography>
              </div>
              <div className="meta-cell">
                <Typography styleType="caption-2">Крайний срок ТОиР</Typography>
                <Typography styleType="subtitle-1" weight="bold">
                  {passport.pipe.status.due_date}
                </Typography>
              </div>
              <div className="meta-cell">
                <Typography styleType="caption-2">Группа / Длина</Typography>
                <Typography styleType="subtitle-1" weight="bold">
                  {passport.pipe.group_code} · {passport.pipe.length_m ?? '—'} м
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
                <Typography styleType="caption-2">История ремонтов</Typography>
                <Typography styleType="caption-1" weight="semibold">
                  {passport.repairs.map((r) => r.raw_date_label).join(' · ') || 'Нет'}
                </Typography>
              </div>
            </div>

            <Divider />

            <div className="toolbar-row">
              <div className="toolbar-group" style={{ gap: 10 }}>
                <Typography styleType="subtitle-1" weight="bold">
                  Замеры по точкам
                </Typography>
                {passport.measurements.length > 0 ? (
                  <Selector
                    size="s"
                    width={195}
                    value={String(activeMeasurement?.id ?? '')}
                    items={passport.measurements.map((m) => ({
                      label: `${formatDateRu(m.measured_at)} (${m.source === 'manual' ? 'ручной' : 'Excel'})`,
                      value: String(m.id),
                    }))}
                    onChange={(v) => setSelectedMeasurementId(Number(v))}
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

            {activeMeasurement ? (
              <>
                <div className="polar-layout">
                  <PolarSectionSvg
                    pipeLabel={passport.pipe.label}
                    points={activeMeasurement.points}
                    thresholds={passport.thresholds}
                  />
                  <div className="field-stack" style={{ gap: 8 }}>
                    <Typography styleType="subtitle-1" weight="bold">
                      Схема точек сечения ({formatDateRu(activeMeasurement.measured_at)})
                    </Typography>
                    <Typography styleType="body-2">
                      Точек замера: <b>{activeMeasurement.points_count}</b> · Порог замены:{' '}
                      <b>{passport.thresholds.replace_thickness_mm} мм</b> · Порог разворота:{' '}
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
                          setPassport(updated)
                        }}
                      >
                        Защитить этот замер от перезаписи импортом Excel
                      </Checkbox>
                    ) : null}
                  </div>
                </div>

                <div className="table-scroll-x">
                  <Table<MeasurementPointDto>
                    cols={pointCols}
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
            setPassport(updated)
            await loadMatrix()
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
            setPassport(updated)
            setSelectedMeasurementId(updated.measurements[0]?.id ?? null)
            await loadMatrix()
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
        footer={
          <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
            <Button htmlType="button" styleType="secondary" size="m" onClick={() => setDeleteMeasOpen(false)}>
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
                  setPassport(updated)
                  setSelectedMeasurementId(updated.measurements[0]?.id ?? null)
                  setDeleteMeasOpen(false)
                  await loadMatrix()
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

      <HierarchyObjectModal
        open={hierarchyModal.open}
        mode={hierarchyModal.mode}
        defaultLevel="pipe"
        editingPipe={hierarchyModal.editingPipe}
        onClose={() => setHierarchyModal((prev) => ({ ...prev, open: false }))}
        onSubmitAdd={async (input) => {
          await slurryClient.createObject(input)
          await loadMatrix()
        }}
        onSubmitEdit={async (input) => {
          const updated = await slurryClient.updatePipe(input)
          if (passport && passport.pipe.id === updated.pipe.id) {
            setPassport(updated)
          }
          await loadMatrix()
        }}
      />
    </div>
  )
}
