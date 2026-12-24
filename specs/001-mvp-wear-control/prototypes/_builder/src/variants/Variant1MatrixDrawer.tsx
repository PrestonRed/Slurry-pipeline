import React, { useMemo, useState } from 'react'
import {
  Avatar,
  Badge,
  Breadcrumbs,
  Button,
  DefaultThemeProvider,
  Drawer,
  EmptyContent,
  InlineMessage,
  InputSearch,
  NavigationBar,
  Selector,
  SideMenu,
  Skeleton,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'svs-react-ui'
import type { ExtendedTableDataProps, SideMenuGroup, TabItem, TableColProps } from 'svs-react-ui'
import {
  BookIconM,
  CardUploadIconM,
  ChartBarIconM,
  ChartSquareBarIconM,
  ChevronDownIconM,
  ChevronRightIconM,
  CircleWarningFillIconM,
} from 'svs-react-ui/icons'
import {
  INITIAL_PIPES,
  PIPE_STATUS,
  recalculatePipe,
  statusMeta,
  statusRank,
  type PipeRecord,
} from '../data/mockPipes'
import { PolarSectionSvg } from '../components/PolarSectionSvg'
import { EditPointModal, ExcelUploadModal } from '../components/SharedModals'

const UI_STATE = {
  NORMAL: 'normal',
  LOADING: 'loading',
  EMPTY: 'empty',
} as const
type UiStateKind = (typeof UI_STATE)[keyof typeof UI_STATE]

interface MatrixRow extends ExtendedTableDataProps {
  id: string
  nodeType: 'pv' | 'line' | 'picket' | 'pipe'
  name: string
  status: PipeRecord['status']
  minThicknessText: string
  remainingText: string
  summaryText: string
  dueDate: string
  calcMode: string
  pipe?: PipeRecord
  _children?: MatrixRow[]
}

interface PointTableRow {
  id: string
  idx: number
  pointLabel: string
  angleText: string
  currentText: string
  origText: string
  sourceText: string
  reasonText: string
}

export const Variant1MatrixDrawer: React.FC = () => {
  const [pipes, setPipes] = useState<PipeRecord[]>(INITIAL_PIPES)
  const [pilotOnly, setPilotOnly] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')
  const [searchText, setSearchText] = useState('')
  const [sortBy, setSortBy] = useState<'criticality' | 'name'>('criticality')
  const [uiState, setUiState] = useState<UiStateKind>(UI_STATE.NORMAL)
  const [selectedPipeId, setSelectedPipeId] = useState<string | null>(null)
  const [drawerTab, setDrawerTab] = useState<'info' | 'points'>('info')
  const [editPointIdx, setEditPointIdx] = useState<number | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [activeNav, setActiveNav] = useState('matrix')

  const scopedPipes = useMemo(
    () => pipes.filter((p) => !pilotOnly || p.pilot),
    [pipes, pilotOnly],
  )

  const filteredPipes = useMemo(() => {
    if (uiState === UI_STATE.EMPTY) return []
    const q = searchText.trim().toLowerCase()
    return scopedPipes.filter((p) => {
      if (statusFilter === 'deviation' && !p.deviationText) return false
      if (statusFilter !== 'all' && statusFilter !== 'deviation' && p.status !== statusFilter) {
        return false
      }
      if (!q) return true
      return `${p.label} ${p.picket} ${p.pv} ${p.recommendation}`.toLowerCase().includes(q)
    })
  }, [scopedPipes, statusFilter, searchText, uiState])

  const [collapsedNodes, setCollapsedNodes] = useState<Record<string, boolean>>({})

  const toggleNode = (nodeId: string) => {
    setCollapsedNodes((prev) => ({ ...prev, [nodeId]: !prev[nodeId] }))
  }

  const flatTreeRows = useMemo<MatrixRow[]>(() => {
    const byPv = new Map<string, PipeRecord[]>()
    for (const p of filteredPipes) {
      const list = byPv.get(p.pv) ?? []
      list.push(p)
      byPv.set(p.pv, list)
    }

    const rows: MatrixRow[] = []
    for (const [pvName, pvPipes] of byPv.entries()) {
      const pvId = `pv-${pvName}`
      const worstPv = pvPipes.toSorted((a, b) => statusRank(a.status) - statusRank(b.status))[0]
      const pvMins = pvPipes.map((x) => x.minThickness).filter((v): v is number => v !== null)

      rows.push({
        id: pvId,
        nodeType: 'pv',
        name: pvName,
        status: worstPv.status,
        minThicknessText: pvMins.length ? `${Math.min(...pvMins).toFixed(1)} мм` : '—',
        remainingText: worstPv.remainingMonths !== null ? `${worstPv.remainingMonths} мес.` : '—',
        summaryText: `Зам: ${pvPipes.filter((x) => x.status === PIPE_STATUS.REPLACE).length} · Разв: ${pvPipes.filter((x) => x.status === PIPE_STATUS.TURN).length}`,
        dueDate: '—',
        calcMode: '—',
      })

      if (collapsedNodes[pvId]) continue

      const byPicket = new Map<string, PipeRecord[]>()
      for (const p of pvPipes) {
        const key = `${p.line} · ${p.picket}`
        const pkList = byPicket.get(key) ?? []
        pkList.push(p)
        byPicket.set(key, pkList)
      }

      for (const [pkLabel, pkPipes] of byPicket.entries()) {
        const pkId = `pk-${pvName}-${pkLabel}`
        const sortedPk =
          sortBy === 'criticality'
            ? pkPipes.toSorted((a, b) => statusRank(a.status) - statusRank(b.status))
            : pkPipes.toSorted((a, b) => a.label.localeCompare(b.label))
        const worstPk = pkPipes.toSorted((a, b) => statusRank(a.status) - statusRank(b.status))[0]
        const pkMins = pkPipes.map((x) => x.minThickness).filter((v): v is number => v !== null)

        rows.push({
          id: pkId,
          nodeType: 'picket',
          name: `${pkLabel} (${pkPipes.length})`,
          status: worstPk.status,
          minThicknessText: pkMins.length ? `${Math.min(...pkMins).toFixed(1)} мм` : '—',
          remainingText: worstPk.remainingMonths !== null ? `${worstPk.remainingMonths} мес.` : '—',
          summaryText: `Зам: ${pkPipes.filter((x) => x.status === PIPE_STATUS.REPLACE).length} · Разв: ${pkPipes.filter((x) => x.status === PIPE_STATUS.TURN).length}`,
          dueDate: '—',
          calcMode: '—',
        })

        if (collapsedNodes[pkId]) continue

        for (const pipe of sortedPk) {
          rows.push({
            id: pipe.id,
            nodeType: 'pipe',
            name: `${pipe.label} (${pipe.group})`,
            status: pipe.status,
            minThicknessText: pipe.minThickness !== null ? `${pipe.minThickness.toFixed(1)} мм` : '—',
            remainingText: pipe.remainingMonths !== null ? `${pipe.remainingMonths} мес.` : '—',
            summaryText: pipe.recommendation,
            dueDate: pipe.dueDate,
            calcMode: pipe.calcMode,
            pipe,
          })
        }
      }
    }
    return rows
  }, [filteredPipes, sortBy, collapsedNodes])

  const selectedPipe = useMemo(
    () => pipes.find((p) => p.id === selectedPipeId) ?? null,
    [pipes, selectedPipeId],
  )

  const handleSavePoint = (pipeId: string, ptIdx: number, value: number | null, reason: string) => {
    setPipes((prev) =>
      prev.map((p) => {
        if (p.id !== pipeId) return p
        const nextPoints = [...p.points]
        nextPoints[ptIdx] = value
        return recalculatePipe({
          ...p,
          points: nextPoints,
          editReasons: { ...p.editReasons, [ptIdx]: reason },
        })
      }),
    )
  }

  const sideMenuData: SideMenuGroup[] = useMemo(
    () => [
      {
        key: 'ops',
        label: 'Оперативный контроль',
        items: [
          {
            key: 'matrix',
            title: 'Матрица состояния',
            description: 'ПВ → Линия → Пикет → Труба',
            icon: <ChartSquareBarIconM />,
            afterText: (
              <Badge
                status="error"
                count={scopedPipes.filter((p) => p.status === PIPE_STATUS.REPLACE).length}
                size="s"
              />
            ),
          },
          {
            key: 'upload',
            title: 'Загрузка Excel',
            description: 'Импорт замеров FR-6 / FR-14',
            icon: <CardUploadIconM />,
          },
        ],
      },
      {
        key: 'dicts',
        label: 'Справочники',
        items: [
          {
            key: 'equipment',
            title: 'Оборудование (24 ПВ)',
            description: 'Иерархия и ремонты FR-2',
            icon: <BookIconM />,
          },
          {
            key: 'wear',
            title: 'Износ и профили',
            description: 'Каскад FR-4, секторы CR-2, CR-6',
            icon: <ChartBarIconM />,
          },
          {
            key: 'thresholds',
            title: 'Критические толщины',
            description: 'Пороги К-1 / К-2 / К-3 (FR-5)',
            icon: <CircleWarningFillIconM />,
          },
        ],
      },
    ],
    [scopedPipes],
  )

  const statusTabItems: TabItem[] = useMemo(
    () => [
      { key: 'all', label: `Все (${scopedPipes.length})` },
      {
        key: PIPE_STATUS.REPLACE,
        label: `Замена (${scopedPipes.filter((p) => p.status === PIPE_STATUS.REPLACE).length})`,
      },
      {
        key: PIPE_STATUS.TURN,
        label: `Разворот (${scopedPipes.filter((p) => p.status === PIPE_STATUS.TURN).length})`,
      },
      {
        key: 'deviation',
        label: `Отклонения CR-4 (${scopedPipes.filter((p) => Boolean(p.deviationText)).length})`,
      },
      {
        key: PIPE_STATUS.OPERATE,
        label: `Эксплуатация (${scopedPipes.filter((p) => p.status === PIPE_STATUS.OPERATE).length})`,
      },
      {
        key: PIPE_STATUS.NODATA,
        label: `Без замеров (${scopedPipes.filter((p) => p.status === PIPE_STATUS.NODATA).length})`,
      },
    ],
    [scopedPipes],
  )

  const tableCols: TableColProps<MatrixRow>[] = useMemo(
    () => [
      {
        name: 'name',
        title: 'Иерархия (ПВ → Пикет → Труба)',
        width: 245,
        render: (_val, row) => {
          const indent = row.nodeType === 'pv' ? 0 : row.nodeType === 'picket' ? 16 : 36
          const isGroup = row.nodeType === 'pv' || row.nodeType === 'picket'
          const isClosed = Boolean(collapsedNodes[row.id])
          return (
            <div style={{ paddingLeft: indent }}>
              {isGroup ? (
                <Button
                  htmlType="button"
                  styleType="link"
                  size="xs"
                  beforeContent={isClosed ? <ChevronRightIconM /> : <ChevronDownIconM />}
                  onClick={() => toggleNode(row.id)}
                >
                  {row.name}
                </Button>
              ) : (
                <div>
                  <Typography styleType="body-2" weight="semibold">
                    {row.name}
                  </Typography>
                  {row.pipe ? (
                    <div className="flags-wrap" style={{ marginTop: 4 }}>
                      {row.pipe.isCorner ? (
                        <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
                          Угловая
                        </Tag.StatusTag>
                      ) : null}
                      {row.pipe.isCrossing ? (
                        <Tag.StatusTag status="neutral" variant="outline" size="s" closable={false}>
                          Переезд
                        </Tag.StatusTag>
                      ) : null}
                      {row.pipe.deviationText ? (
                        <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
                          ! CR-4
                        </Tag.StatusTag>
                      ) : null}
                      {Object.keys(row.pipe.editReasons).length > 0 ? (
                        <Tag.StatusTag status="edited" variant="fill" size="s" closable={false}>
                          Правка CR-3
                        </Tag.StatusTag>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          )
        },
      },
      {
        name: 'status',
        title: 'Статус',
        width: 120,
        render: (_val, row) => {
          const meta = statusMeta(row.status)
          return (
            <Tag.StatusTag
              status={meta.tagStatus}
              variant={row.status === PIPE_STATUS.REPLACE || row.status === PIPE_STATUS.TURN ? 'fill' : 'outline'}
              size="s"
              closable={false}
            >
              {meta.label}
            </Tag.StatusTag>
          )
        },
      },
      { name: 'minThicknessText', title: 'Мин. мм', width: 85 },
      { name: 'remainingText', title: 'Остаток', width: 80 },
      { name: 'summaryText', title: 'Рекомендация', width: 175 },
      { name: 'dueDate', title: 'Срок ТОиР', width: 95 },
      { name: 'calcMode', title: 'Режим CR-6', width: 155 },
    ],
    [collapsedNodes],
  )

  const pointRows: PointTableRow[] = useMemo(() => {
    if (!selectedPipe) return []
    const count = selectedPipe.points.length
    return selectedPipe.points.map((val, idx) => ({
      id: `pt-${idx}`,
      idx,
      pointLabel: `Т.${idx + 1}`,
      angleText: `${(((idx + 0.5) * 360) / count).toFixed(1)}°`,
      currentText: val === null ? 'Нет доступа' : `${val.toFixed(1)} мм`,
      origText:
        selectedPipe.origPoints[idx] === null
          ? 'Нет доступа'
          : `${selectedPipe.origPoints[idx].toFixed(1)} мм`,
      sourceText: selectedPipe.editReasons[idx] ? 'Ручная правка CR-3' : 'Импорт Excel',
      reasonText: selectedPipe.editReasons[idx] ?? '—',
    }))
  }, [selectedPipe])

  const pointCols: TableColProps<PointTableRow>[] = useMemo(
    () => [
      { name: 'pointLabel', title: 'Точка', width: 70 },
      { name: 'angleText', title: 'Угол CR-1', width: 85 },
      { name: 'currentText', title: 'Текущее', width: 105 },
      { name: 'origText', title: 'Исходное', width: 105 },
      {
        name: 'sourceText',
        title: 'Источник',
        width: 150,
        render: (val, row) =>
          row.reasonText !== '—' ? (
            <div>
              <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
                {String(val)}
              </Tag.StatusTag>
              <div>
                <Typography styleType="caption-2">{row.reasonText}</Typography>
              </div>
            </div>
          ) : (
            <Typography styleType="caption-1">{String(val)}</Typography>
          ),
      },
    ],
    [],
  )

  return (
    <DefaultThemeProvider>
      <div className="app-root">
        <div className="app-shell-with-sidebar">
          <div className="sidebar-rail">
            <SideMenu
              data={sideMenuData}
              defaultSelectedKeys={[activeNav]}
              showToggle
              closeText="Свернуть"
              width={236}
              onItemClick={(item) => {
                const key = String(item.key)
                setActiveNav(key)
                if (key === 'upload') setUploadOpen(true)
              }}
            />
          </div>

          <div className="app-main-col">
            <div className="nav-bar-wrap">
              <NavigationBar
                items={[
                  { title: 'Пульпопроводы', path: '#root' },
                  { title: 'Матрица состояния' },
                ]}
                onClick={(e) => e.preventDefault()}
                title="Матрица состояния пульпопроводов"
                caption="Этап 0 + Этап 1 MVP · CR-1…CR-6"
                rightContent={
                  <div className="toolbar-group">
                    <Switch
                      checked={pilotOnly}
                      size="m"
                      labelPosition="right"
                      onChange={(e) => setPilotOnly(e.target.checked)}
                    >
                      Пилот ПК 0–6
                    </Switch>
                    <Button
                      htmlType="button"
                      styleType="secondary"
                      size="m"
                      beforeContent={<CardUploadIconM />}
                      onClick={() => setUploadOpen(true)}
                    >
                      Excel
                    </Button>
                    <Avatar alt="Иванов П.С." size="m" status="success" />
                  </div>
                }
              />
            </div>

            <main className="app-content">
              <InlineMessage
                status="info"
                type="colorful"
                closable={false}
                text="Вариант 1 из 5 — Классическая матрица + Drawer (реальные компоненты svs-react-ui@13.5.0: SideMenu, NavigationBar, Tabs, Table с деревом _children, Tag.StatusTag, Drawer, Modal, Upload)."
                afterContent={
                  <div className="toolbar-group">
                    <Button
                      htmlType="button"
                      size="xs"
                      styleType={uiState === UI_STATE.NORMAL ? 'primary' : 'secondary'}
                      onClick={() => setUiState(UI_STATE.NORMAL)}
                    >
                      Данные
                    </Button>
                    <Button
                      htmlType="button"
                      size="xs"
                      styleType={uiState === UI_STATE.LOADING ? 'primary' : 'secondary'}
                      onClick={() => setUiState(UI_STATE.LOADING)}
                    >
                      Skeleton
                    </Button>
                    <Button
                      htmlType="button"
                      size="xs"
                      styleType={uiState === UI_STATE.EMPTY ? 'primary' : 'secondary'}
                      onClick={() => setUiState(UI_STATE.EMPTY)}
                    >
                      Пусто
                    </Button>
                    <Button
                      htmlType="button"
                      size="xs"
                      styleType="link"
                      onClick={() => {
                        window.location.href = 'index.html'
                      }}
                    >
                      Все 5 вариантов
                    </Button>
                  </div>
                }
              />

              <section className="kpi-grid-5" aria-label="Ключевые показатели участка">
                <div className="surface-panel">
                  <Typography styleType="caption-1">Требуется замена</Typography>
                  <div style={{ marginTop: 6 }}>
                    <Badge
                      status="error"
                      indicator="dot"
                      text={
                        <Typography styleType="title-2" weight="bold">
                          {scopedPipes.filter((p) => p.status === PIPE_STATUS.REPLACE).length}
                        </Typography>
                      }
                    />
                  </div>
                </div>
                <div className="surface-panel">
                  <Typography styleType="caption-1">Требуется разворот</Typography>
                  <div style={{ marginTop: 6 }}>
                    <Badge
                      status="warning"
                      indicator="dot"
                      text={
                        <Typography styleType="title-2" weight="bold">
                          {scopedPipes.filter((p) => p.status === PIPE_STATUS.TURN).length}
                        </Typography>
                      }
                    />
                  </div>
                </div>
                <div className="surface-panel">
                  <Typography styleType="caption-1">Приближается (≤ 6 мес.)</Typography>
                  <div style={{ marginTop: 6 }}>
                    <Badge
                      status="processing"
                      indicator="dot"
                      text={
                        <Typography styleType="title-2" weight="bold">
                          {scopedPipes.filter((p) => p.approaching).length}
                        </Typography>
                      }
                    />
                  </div>
                </div>
                <div className="surface-panel">
                  <Typography styleType="caption-1">Отклонения CR-4</Typography>
                  <div style={{ marginTop: 6 }}>
                    <Badge
                      status="error"
                      indicator="square"
                      text={
                        <Typography styleType="title-2" weight="bold">
                          {scopedPipes.filter((p) => Boolean(p.deviationText)).length}
                        </Typography>
                      }
                    />
                  </div>
                </div>
                <div className="surface-panel">
                  <Typography styleType="caption-1">По истории CR-6 (МНК)</Typography>
                  <div style={{ marginTop: 6 }}>
                    <Badge
                      status="success"
                      indicator="dot"
                      text={
                        <Typography styleType="title-2" weight="bold">
                          {Math.round(
                            (scopedPipes.filter((p) => p.isHistorical).length /
                              Math.max(1, scopedPipes.length)) *
                              100,
                          )}
                          %
                        </Typography>
                      }
                    />
                  </div>
                </div>
              </section>

              <section className="surface-panel surface-panel--flush">
                <div className="status-tabs">
                  <div className="status-tabs__scroll">
                    <Tabs
                      activeKey={statusFilter}
                      className="status-tabs__control"
                      items={statusTabItems}
                      size="s"
                      onChange={(key) => setStatusFilter(key)}
                    />
                  </div>
                </div>

                <div style={{ padding: 14 }} className="toolbar-row">
                  <div className="toolbar-group">
                    <InputSearch
                      value={searchText}
                      placeholder="Поиск по трубе или пикету..."
                      clearable
                      size="m"
                      enterButton={false}
                      onChange={(e) => setSearchText(e.target.value)}
                      onClear={() => setSearchText('')}
                      onSearch={(val) => setSearchText(val)}
                    />
                    <Selector
                      width={260}
                      size="m"
                      value={sortBy}
                      items={[
                        { label: 'Сортировка: по критичности', value: 'criticality' },
                        { label: 'Сортировка: по наименованию', value: 'name' },
                      ]}
                      onChange={(val) => setSortBy(val === 'name' ? 'name' : 'criticality')}
                    />
                  </div>
                  <Typography styleType="caption-1">
                    Нажмите «Паспорт» в строке трубы для просмотра и правки замеров CR-3
                  </Typography>
                </div>

                {uiState === UI_STATE.LOADING ? (
                  <div style={{ padding: 20 }}>
                    <Skeleton heading paragraph={{ rows: 5 }} />
                  </div>
                ) : flatTreeRows.length === 0 ? (
                  <div style={{ padding: '32px 20px' }}>
                    <EmptyContent
                      title="Трубы по выбранным условиям не найдены"
                      description="Сбросьте фильтр статуса, строку поиска или отключите ограничение пилотного участка."
                      afterContent={
                        <Button
                          htmlType="button"
                          styleType="secondary"
                          size="s"
                          onClick={() => {
                            setUiState(UI_STATE.NORMAL)
                            setStatusFilter('all')
                            setSearchText('')
                          }}
                        >
                          Сбросить фильтры
                        </Button>
                      }
                    />
                  </div>
                ) : (
                  <Table<MatrixRow>
                    cols={tableCols}
                    data={flatTreeRows}
                    keyName="id"
                    hiddenHeader
                    hiddenFooter
                    size="s"
                    width="100%"
                    columnActions={{
                      title: 'Действия',
                      width: 105,
                      buttons: (row) => {
                        const typed = row as MatrixRow
                        if (typed.nodeType !== 'pipe' || !typed.pipe) return []
                        return [
                          {
                            title: 'Паспорт',
                            styleType: 'secondary',
                            size: 'xs',
                            onClick: () => {
                              setSelectedPipeId(typed.pipe!.id)
                              setDrawerTab('info')
                            },
                          },
                        ]
                      },
                    }}
                  />
                )}
              </section>
            </main>
          </div>
        </div>

        <Drawer
          open={Boolean(selectedPipe)}
          onClose={() => setSelectedPipeId(null)}
          title={selectedPipe ? `Паспорт трубы ${selectedPipe.label}` : ''}
          width={680}
          footer={
            <div className="toolbar-row" style={{ width: '100%' }}>
              <Typography styleType="caption-1">
                Ручные правки точек (CR-3) сохраняют исходный импорт и пишутся в аудит
              </Typography>
              <Button
                htmlType="button"
                styleType="primary"
                size="m"
                onClick={() => setDrawerTab('points')}
              >
                Перейти к правке замеров
              </Button>
            </div>
          }
        >
          {selectedPipe ? (
            <div className="field-stack" style={{ gap: 14 }}>
              <div className="toolbar-row">
                <Breadcrumbs
                  items={[
                    { title: selectedPipe.pv },
                    { title: selectedPipe.line },
                    { title: selectedPipe.picket },
                    { title: selectedPipe.label },
                  ]}
                />
                <Tag.StatusTag status={statusMeta(selectedPipe.status).tagStatus} variant="fill" size="m" closable={false}>
                  {statusMeta(selectedPipe.status).label}
                </Tag.StatusTag>
              </div>

              <div className="status-tabs">
                <div className="status-tabs__scroll">
                  <Tabs
                    activeKey={drawerTab}
                    className="status-tabs__control"
                    size="s"
                    items={[
                      { key: 'info', label: 'Паспорт и расчёт' },
                      { key: 'points', label: `Замеры и правка CR-3 (${selectedPipe.points.length})` },
                    ]}
                    onChange={(k) => setDrawerTab(k === 'points' ? 'points' : 'info')}
                  />
                </div>
              </div>

              {drawerTab === 'info' ? (
                <div className="field-stack" style={{ gap: 12 }}>
                  {selectedPipe.deviationText ? (
                    <InlineMessage
                      status="error"
                      type="colorful"
                      closable={false}
                      text={`Контроль адекватности (CR-4): ${selectedPipe.deviationText}. Проверьте замер или возможный неучтённый ремонт.`}
                    />
                  ) : null}
                  {selectedPipe.calcNote ? (
                    <InlineMessage
                      status="info"
                      type="colorful"
                      closable={false}
                      text={`Расчётное ядро (CR-6): ${selectedPipe.calcNote}`}
                    />
                  ) : null}

                  <div className="meta-grid-3">
                    <div className="meta-cell">
                      <Typography styleType="caption-2">Рекомендация ТОиР</Typography>
                      <div>
                        <Typography styleType="subtitle-3" weight="semibold">
                          {selectedPipe.recommendation}
                        </Typography>
                      </div>
                    </div>
                    <div className="meta-cell">
                      <Typography styleType="caption-2">Крайний срок / Остаток</Typography>
                      <div>
                        <Typography styleType="subtitle-3" weight="semibold">
                          {selectedPipe.dueDate} ({selectedPipe.remainingMonths ?? '—'} мес.)
                        </Typography>
                      </div>
                    </div>
                    <div className="meta-cell">
                      <Typography styleType="caption-2">Режим расчёта</Typography>
                      <div>
                        <Typography styleType="subtitle-3" weight="semibold">
                          {selectedPipe.calcMode}
                        </Typography>
                      </div>
                    </div>
                    <div className="meta-cell">
                      <Typography styleType="caption-2">Эффективная скорость</Typography>
                      <div>
                        <Typography styleType="subtitle-3" weight="semibold">
                          {selectedPipe.rateText}
                        </Typography>
                      </div>
                    </div>
                    <div className="meta-cell">
                      <Typography styleType="caption-2">Группа / Длина</Typography>
                      <div>
                        <Typography styleType="subtitle-3" weight="semibold">
                          {selectedPipe.group} · {selectedPipe.lengthM} м
                        </Typography>
                      </div>
                    </div>
                    <div className="meta-cell">
                      <Typography styleType="caption-2">История ремонтов</Typography>
                      <div>
                        <Typography styleType="subtitle-3" weight="semibold">
                          {selectedPipe.repairs.length ? selectedPipe.repairs.join(', ') : 'Нет'}
                        </Typography>
                      </div>
                    </div>
                  </div>

                  {selectedPipe.points.length > 0 ? (
                    <div className="surface-panel polar-layout">
                      <PolarSectionSvg pipe={selectedPipe} />
                      <div className="field-stack">
                        <Typography styleType="subtitle-2" weight="bold">
                          Симметричная разметка точек (CR-1)
                        </Typography>
                        <Typography styleType="body-2">
                          N = {selectedPipe.points.length} точек, смещение полшага: Т.1 ={' '}
                          {(180 / selectedPipe.points.length).toFixed(1)}° от «12 часов» по часовой
                          стрелке.
                        </Typography>
                        <Typography styleType="caption-1">
                          Красный пунктир — порог замены ({selectedPipe.group === 'К-1' ? 5 : 4} мм),
                          оранжевый — порог разворота ({selectedPipe.group === 'К-1' ? 6 : 5} мм).
                        </Typography>
                      </div>
                    </div>
                  ) : (
                    <EmptyContent
                      title="Нет точек толщинометрии"
                      description="Труба относится к категории «Бандаж» или «Неизмеряемая»."
                    />
                  )}
                </div>
              ) : selectedPipe.points.length > 0 ? (
                <div className="field-stack" style={{ gap: 10 }}>
                  <div className="toolbar-row">
                    <Typography styleType="subtitle-3" weight="semibold">
                      Замер от {selectedPipe.measuredAt} (цеховой формат)
                    </Typography>
                    <Selector
                      width={220}
                      size="s"
                      value="2025"
                      items={[
                        { label: '19.08.2025 (последний)', value: '2025' },
                        { label: '15.08.2024 (история)', value: '2024' },
                        { label: '19.08.2023 (после Р)', value: '2023' },
                        { label: '19.08.2022 (приведён 180°)', value: '2022' },
                      ]}
                    />
                  </div>
                  <Table<PointTableRow>
                    cols={pointCols}
                    data={pointRows}
                    keyName="id"
                    hiddenHeader
                    hiddenFooter
                    size="s"
                    width="100%"
                    columnActions={{
                      title: '',
                      width: 100,
                      buttons: [
                        {
                          title: 'Править',
                          styleType: 'secondary',
                          size: 'xs',
                          onClick: (row) => setEditPointIdx((row as PointTableRow).idx),
                        },
                      ],
                    }}
                  />
                </div>
              ) : (
                <EmptyContent title="Нет точек для корректировки" />
              )}
            </div>
          ) : null}
        </Drawer>

        <EditPointModal
          open={editPointIdx !== null}
          pipe={selectedPipe}
          pointIndex={editPointIdx}
          onClose={() => setEditPointIdx(null)}
          onSave={handleSavePoint}
        />

        <ExcelUploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} />
      </div>
    </DefaultThemeProvider>
  )
}
