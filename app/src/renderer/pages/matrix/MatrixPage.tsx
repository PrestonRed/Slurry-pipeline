import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Button,
  EmptyContent,
  InlineMessage,
  InputSearch,
  Skeleton,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'svs-react-ui'
import type { TabItem, TableColProps } from 'svs-react-ui'
import { ChevronDownIconM, ChevronRightIconM } from 'svs-react-ui/icons'
import type {
  ActionCode,
  MatrixFilterKey,
  MatrixKpiDto,
  MatrixOverviewDto,
  PipePassportDto,
  PipeStatusCode,
  PipeSummaryDto,
} from '@domain/types'
import { ForecastChart24m } from '@/entities/matrix/ForecastChart24m'
import { KpiCardGrid } from '@/entities/matrix/KpiCardGrid'
import { slurryClient } from '@/shared/api/slurryClient'
import { formatMonthFullRu, statusMeta } from '@/shared/lib/format'
import { PipePassportDrawer } from '@/widgets/pipe-passport/PipePassportDrawer'

interface MatrixPageProps {
  canEdit: boolean
  isDark: boolean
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

const EMPTY_KPI: MatrixKpiDto = {
  total: 0,
  replace_total: 0,
  replace_emergency: 0,
  turn_total: 0,
  operate_total: 0,
  operate_approaching_replace: 0,
  operate_approaching_turn: 0,
  alert_horizon_label: '6 мес.',
  error_deviation_total: 0,
  error_negative_dynamics: 0,
  coverage_measured_this_year: 0,
  coverage_measurable_total: 0,
  coverage_pct: 0,
  hidden_bandages_count: 0,
}

export const MatrixPage: React.FC<MatrixPageProps> = ({ canEdit, isDark }) => {
  const [overview, setOverview] = useState<MatrixOverviewDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filter, setFilter] = useState<MatrixFilterKey>('all')
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
  const [selectedMonthAction, setSelectedMonthAction] = useState<ActionCode | null>(null)
  const [search, setSearch] = useState('')
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())
  const [initializedExpand, setInitializedExpand] = useState(false)
  const [passport, setPassport] = useState<PipePassportDto | null>(null)

  const currentYear = new Date().getFullYear()

  const loadMatrix = useCallback(async () => {
    setError('')
    try {
      const data = await slurryClient.getMatrixOverview({
        filter,
        search,
        due_month: selectedMonth,
        due_action: selectedMonthAction,
      })
      setOverview(data)
      if ((!initializedExpand || selectedMonth) && data.pipelines.length > 0) {
        if (selectedMonth) {
          // Auto-expand all nodes matching the selected forecast month
          const expandAll = new Set<string>()
          for (const pv of data.pipelines) {
            expandAll.add(`pv-${pv.id}`)
            for (const ln of pv.lines) {
              expandAll.add(`line-${ln.id}`)
              for (const pk of ln.pickets) {
                expandAll.add(`pk-${pk.id}`)
              }
            }
          }
          setExpandedIds(expandAll)
        } else if (!initializedExpand) {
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
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить матрицу состояния.')
    } finally {
      setLoading(false)
    }
  }, [filter, search, selectedMonth, selectedMonthAction, initializedExpand])

  useEffect(() => {
    void loadMatrix()
  }, [loadMatrix])

  const handleSelectForecastMonth = (monthKey: string | null, action: ActionCode | null = null) => {
    setSelectedMonth(monthKey)
    setSelectedMonthAction(monthKey ? action : null)
    if (monthKey) {
      setFilter('all')
    }
  }

  const openPassport = async (pipeId: number) => {
    try {
      const data = await slurryClient.getPipePassport(pipeId)
      setPassport(data)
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
        dueDate: pv.due_date,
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
          dueDate: ln.due_date,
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
            dueDate: pk.due_date,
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

  const filteredPipesCount = useMemo(() => {
    if (!overview) return 0
    return overview.pipelines.reduce((sum, pv) => sum + pv.pipes_count, 0)
  }, [overview])

  const cols: TableColProps<FlatTreeRow>[] = [
    {
      name: 'label',
      title: 'Пульповод → Линия → Пикет → Труба',
      width: 310,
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
            {row.pipe ? (
              <button
                type="button"
                className="pipe-link-btn"
                onClick={() => void openPassport(row.pipe!.id)}
              >
                {row.label}
              </button>
            ) : (
              <span
                role="button"
                tabIndex={0}
                style={{ cursor: 'pointer', fontWeight: 600 }}
                onClick={() => toggleExpand(row.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    toggleExpand(row.id)
                  }
                }}
              >
                {row.label}
              </span>
            )}
            {row.subtitle ? <Typography styleType="caption-2">{row.subtitle}</Typography> : null}
          </div>
        </div>
      ),
    },
    {
      name: 'status',
      title: 'Статус',
      width: 220,
      render: (_, row) => {
        const meta = statusMeta(row.status)
        return (
          <div className="flags-wrap">
            <Tag.StatusTag status={meta.tagStatus} variant="outline" size="s" closable={false}>
              {meta.label}
            </Tag.StatusTag>
            {row.pipe?.status.is_emergency ? (
              <Tag.StatusTag status="error" variant="fill" size="s" closable={false}>
                Аварийная
              </Tag.StatusTag>
            ) : null}
            {row.pipe?.status.has_deviation ? (
              <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
                Отклонение
              </Tag.StatusTag>
            ) : null}
            {row.pipe?.status.has_negative_dynamics ? (
              <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
                Динамика ↑
              </Tag.StatusTag>
            ) : null}
          </div>
        )
      },
    },
    {
      name: 'minThickness',
      title: 'Мин. толщ.',
      width: 105,
      render: (val) => (val !== null ? `${Number(val).toFixed(1)} мм` : '—'),
    },
    {
      name: 'remainingMonths',
      title: 'Остаток',
      width: 90,
      render: (val) => (val !== null ? `${String(val)} мес.` : '—'),
    },
    { name: 'dueDate', title: 'Срок ТОиР', width: 105 },
    {
      name: 'replaceCount',
      title: 'Зам. / Разв.',
      width: 95,
      render: (_, row) => (
        <Typography styleType="caption-1">
          <b>{row.replaceCount}</b> / <b>{row.turnCount}</b>
        </Typography>
      ),
    },
  ]

  const kpi = overview?.kpi ?? EMPTY_KPI
  const forecast24m = overview?.forecast_24m ?? []
  const m0Key = forecast24m[0]?.month_key ?? ''

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}

      <KpiCardGrid kpi={kpi} activeFilter={filter} onToggleFilter={setFilter} />

      <ForecastChart24m
        data={forecast24m}
        selectedMonth={selectedMonth}
        selectedAction={selectedMonthAction}
        onSelectMonth={handleSelectForecastMonth}
      />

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
                  { key: 'replace', label: `Замена (${kpi.replace_total})` },
                  { key: 'turn', label: `Разворот (${kpi.turn_total})` },
                  { key: 'operate', label: `Эксплуатация (${kpi.operate_total})` },
                  { key: 'error', label: `Ошибка замеров (${kpi.error_deviation_total})` },
                  {
                    key: 'coverage_missing',
                    label: `Без замера в ${currentYear} (${Math.max(0, kpi.coverage_measurable_total - kpi.coverage_measured_this_year)})`,
                  },
                ] satisfies TabItem[]
              }
            />
          </div>
        </div>

        <div style={{ padding: 16 }} className="field-stack">
          <div className="toolbar-row">
            <div style={{ width: 310, maxWidth: '100%' }}>
              <InputSearch
                size="m"
                value={search}
                placeholder="Поиск ПВ, пикета, трубы..."
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {kpi.hidden_bandages_count > 0 ? (
              <Typography styleType="caption-1">
                Бандажи ({kpi.hidden_bandages_count} шт.) скрыты в Матрице — доступны в разделе «Оборудование»
              </Typography>
            ) : null}
          </div>

          {selectedMonth ? (
            <InlineMessage
              status="info"
              type="colorful"
              closable
              onClose={() => handleSelectForecastMonth(null, null)}
              text={
                <span>
                  <b>
                    Фильтр по графику: {formatMonthFullRu(selectedMonth)}
                    {selectedMonthAction === 'turn'
                      ? ' · только разворот'
                      : selectedMonthAction === 'replace'
                        ? ' · только замена'
                        : ''}
                  </b>{' '}
                  (найдено труб: {filteredPipesCount}).{' '}
                  {selectedMonth === m0Key
                    ? 'Первый месяц включает также просроченные объекты.'
                    : 'Показаны трубы со сроком ТОиР в выбранном месяце.'}
                </span>
              }
              afterContent={
                <Button
                  htmlType="button"
                  styleType="link"
                  size="s"
                  style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                  onClick={() => handleSelectForecastMonth(null, null)}
                >
                  Сбросить месяц
                </Button>
              }
            />
          ) : null}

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
                    setSelectedMonth(null)
                    setSelectedMonthAction(null)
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

      <PipePassportDrawer
        passport={passport}
        canEdit={canEdit}
        isDark={isDark}
        onClose={() => setPassport(null)}
        onPassportChange={setPassport}
        onReloadMatrix={loadMatrix}
      />
    </div>
  )
}
