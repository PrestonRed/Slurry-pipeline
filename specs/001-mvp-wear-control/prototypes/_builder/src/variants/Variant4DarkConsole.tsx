import React, { useMemo, useState } from 'react'
import {
  Badge,
  Button,
  Checkbox,
  DEFAULT_THEME,
  Divider,
  EmptyContent,
  InlineMessage,
  InputSearch,
  NavigationBar,
  Switch,
  Table,
  Tag,
  ThemeProvider,
  Typography,
} from 'svs-react-ui'
import type { TableColProps } from 'svs-react-ui'
import { CardUploadIconM } from 'svs-react-ui/icons'
import {
  INITIAL_PIPES,
  PIPE_STATUS,
  recalculatePipe,
  statusMeta,
  statusRank,
  type PipeRecord,
} from '../data/mockPipes'
import { EditPointModal, ExcelUploadModal } from '../components/SharedModals'

export const Variant4DarkConsole: React.FC = () => {
  const [pipes, setPipes] = useState<PipeRecord[]>(INITIAL_PIPES)
  const [isDark, setIsDark] = useState(true)
  const [pilotOnly, setPilotOnly] = useState(true)
  const [searchText, setSearchText] = useState('')
  const [showReplace, setShowReplace] = useState(true)
  const [showTurn, setShowTurn] = useState(true)
  const [showOperate, setShowOperate] = useState(true)
  const [showNoData, setShowNoData] = useState(true)
  const [onlyK1, setOnlyK1] = useState(false)
  const [onlyDev, setOnlyDev] = useState(false)
  const [onlyCorner, setOnlyCorner] = useState(false)
  const [selectedId, setSelectedId] = useState('p1')
  const [editPointIdx, setEditPointIdx] = useState<number | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)

  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    return pipes
      .filter((p) => {
        if (pilotOnly && !p.pilot) return false
        if (p.status === PIPE_STATUS.REPLACE && !showReplace) return false
        if (p.status === PIPE_STATUS.TURN && !showTurn) return false
        if (p.status === PIPE_STATUS.OPERATE && !showOperate) return false
        if (p.status === PIPE_STATUS.NODATA && !showNoData) return false
        if (onlyK1 && p.group !== 'К-1') return false
        if (onlyDev && !p.deviationText) return false
        if (onlyCorner && !p.isCorner) return false
        if (!q) return true
        return `${p.label} ${p.picket} ${p.pv}`.toLowerCase().includes(q)
      })
      .toSorted((a, b) => statusRank(a.status) - statusRank(b.status))
  }, [
    pipes,
    pilotOnly,
    searchText,
    showReplace,
    showTurn,
    showOperate,
    showNoData,
    onlyK1,
    onlyDev,
    onlyCorner,
  ])

  const selectedPipe = useMemo(
    () => pipes.find((p) => p.id === selectedId) ?? filtered[0] ?? null,
    [pipes, selectedId, filtered],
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

  const resetFilters = () => {
    setSearchText('')
    setPilotOnly(true)
    setShowReplace(true)
    setShowTurn(true)
    setShowOperate(true)
    setShowNoData(true)
    setOnlyK1(false)
    setOnlyDev(false)
    setOnlyCorner(false)
  }

  const cols: TableColProps<PipeRecord>[] = useMemo(
    () => [
      {
        name: 'picket',
        title: 'ПВ · Пикет',
        width: 140,
        render: (_v, row) => `${row.pv} · ${row.picket}`,
      },
      {
        name: 'label',
        title: 'Труба',
        width: 110,
        render: (_v, row) => (
          <Typography styleType="body-2" weight="bold">
            {row.label} ({row.group})
          </Typography>
        ),
      },
      {
        name: 'status',
        title: 'Статус',
        width: 115,
        render: (_v, row) => {
          const meta = statusMeta(row.status)
          return (
            <Tag.StatusTag status={meta.tagStatus} variant="fill" size="s" closable={false}>
              {meta.label}
            </Tag.StatusTag>
          )
        },
      },
      {
        name: 'minThickness',
        title: 'Мин. мм',
        width: 78,
        render: (v) => (v !== null ? `${Number(v).toFixed(1)}` : '—'),
      },
      {
        name: 'remainingMonths',
        title: 'Ост.',
        width: 65,
        render: (v) => (v !== null ? `${String(v)} м.` : '—'),
      },
      { name: 'dueDate', title: 'Срок', width: 92 },
      { name: 'calcMode', title: 'Режим CR-6', width: 165 },
      {
        name: 'deviationText',
        title: 'Флаги',
        width: 120,
        render: (_v, row) => (
          <div className="flags-wrap">
            {row.deviationText ? (
              <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
                ! CR-4
              </Tag.StatusTag>
            ) : null}
            {row.isCorner ? (
              <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
                Угловая
              </Tag.StatusTag>
            ) : null}
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <ThemeProvider theme={DEFAULT_THEME} dark={isDark}>
      <div className={`app-root ${isDark ? 'app-root--dark' : ''}`}>
        <div className="nav-bar-wrap">
          <NavigationBar
            items={[
              { title: 'Пульпопроводы', path: 'index.html' },
              { title: 'Вариант 4 · Диспетчерский пульт' },
            ]}
            caption="ThemeProvider dark={true} из svs-react-ui@13.5.0"
            title="Диспетчерский пульт износа пульпопроводов"
            rightContent={
              <div className="toolbar-group">
                <Switch
                  checked={isDark}
                  size="m"
                  labelPosition="right"
                  onChange={(e) => setIsDark(e.target.checked)}
                >
                  Тёмная тема SVS
                </Switch>
                <Button
                  htmlType="button"
                  styleType="secondary"
                  size="m"
                  beforeContent={<CardUploadIconM />}
                  onClick={() => setUploadOpen(true)}
                >
                  Импорт Excel
                </Button>
                <Button
                  htmlType="button"
                  styleType="primary"
                  size="m"
                  onClick={() => {
                    window.location.href = 'index.html'
                  }}
                >
                  Все 5 вариантов
                </Button>
              </div>
            }
          />
        </div>

        <div className="console-body">
          <aside className="filter-rail" aria-label="Многофакторный фильтр">
            <Typography styleType="subtitle-2" weight="bold">
              Фильтры пульта
            </Typography>
            <InputSearch
              value={searchText}
              placeholder="Труба, пикет..."
              clearable
              size="s"
              enterButton={false}
              onChange={(e) => setSearchText(e.target.value)}
              onClear={() => setSearchText('')}
              onSearch={setSearchText}
            />
            <Switch
              checked={pilotOnly}
              size="s"
              labelPosition="right"
              onChange={(e) => setPilotOnly(e.target.checked)}
            >
              Пилот ПВ 1 (ПК 0–6)
            </Switch>
            <Divider />
            <div className="field-stack">
              <Typography styleType="caption-1" weight="bold">
                Статус ТОиР
              </Typography>
              <Checkbox checked={showReplace} size="s" onChange={setShowReplace}>
                Замена
              </Checkbox>
              <Checkbox checked={showTurn} size="s" onChange={setShowTurn}>
                Разворот
              </Checkbox>
              <Checkbox checked={showOperate} size="s" onChange={setShowOperate}>
                Эксплуатация
              </Checkbox>
              <Checkbox checked={showNoData} size="s" onChange={setShowNoData}>
                Без замеров / Бандаж
              </Checkbox>
            </div>
            <Divider />
            <div className="field-stack">
              <Typography styleType="caption-1" weight="bold">
                Признаки и аномалии
              </Typography>
              <Checkbox checked={onlyK1} size="s" onChange={setOnlyK1}>
                Только группа К-1
              </Checkbox>
              <Checkbox checked={onlyDev} size="s" onChange={setOnlyDev}>
                Только отклонения CR-4
              </Checkbox>
              <Checkbox checked={onlyCorner} size="s" onChange={setOnlyCorner}>
                Только угловые (CR-5)
              </Checkbox>
            </div>
            <Button htmlType="button" styleType="secondary" size="s" onClick={resetFilters}>
              Сбросить фильтры
            </Button>
          </aside>

          <main className="app-main-col app-content app-content--compact">
            <section className="kpi-grid-5">
              <div className="surface-panel">
                <Typography styleType="caption-2">Замена (критично)</Typography>
                <div style={{ marginTop: 4 }}>
                  <Badge
                    status="error"
                    indicator="dot"
                    text={
                      <Typography styleType="title-3" weight="bold">
                        {filtered.filter((p) => p.status === PIPE_STATUS.REPLACE).length}
                      </Typography>
                    }
                  />
                </div>
              </div>
              <div className="surface-panel">
                <Typography styleType="caption-2">Разворот 180°</Typography>
                <div style={{ marginTop: 4 }}>
                  <Badge
                    status="warning"
                    indicator="dot"
                    text={
                      <Typography styleType="title-3" weight="bold">
                        {filtered.filter((p) => p.status === PIPE_STATUS.TURN).length}
                      </Typography>
                    }
                  />
                </div>
              </div>
              <div className="surface-panel">
                <Typography styleType="caption-2">Отклонения CR-4</Typography>
                <div style={{ marginTop: 4 }}>
                  <Badge
                    status="error"
                    indicator="square"
                    text={
                      <Typography styleType="title-3" weight="bold">
                        {filtered.filter((p) => Boolean(p.deviationText)).length}
                      </Typography>
                    }
                  />
                </div>
              </div>
              <div className="surface-panel">
                <Typography styleType="caption-2">МНК «По истории»</Typography>
                <div style={{ marginTop: 4 }}>
                  <Badge
                    status="success"
                    indicator="dot"
                    text={
                      <Typography styleType="title-3" weight="bold">
                        {filtered.filter((p) => p.isHistorical).length}
                      </Typography>
                    }
                  />
                </div>
              </div>
              <div className="surface-panel">
                <Typography styleType="caption-2">Показано строк</Typography>
                <div style={{ marginTop: 4 }}>
                  <Typography styleType="title-3" weight="bold">
                    {filtered.length}
                  </Typography>
                </div>
              </div>
            </section>

            <section className="surface-panel surface-panel--flush">
              <Table<PipeRecord>
                cols={cols}
                data={filtered}
                keyName="id"
                hiddenHeader
                hiddenFooter
                size="s"
                striped
                width="100%"
                emptyContent={
                  <EmptyContent
                    title="Нет строк по текущему фильтру"
                    afterContent={
                      <Button htmlType="button" styleType="secondary" size="s" onClick={resetFilters}>
                        Сбросить фильтры
                      </Button>
                    }
                  />
                }
                columnActions={{
                  title: '',
                  width: 95,
                  buttons: [
                    {
                      title: 'Разбор',
                      styleType: 'secondary',
                      size: 'xs',
                      onClick: (row) => setSelectedId((row as PipeRecord).id),
                    },
                  ],
                }}
              />
            </section>

            {selectedPipe ? (
              <section className="surface-panel two-col-grid">
                <div className="field-stack">
                  <Typography styleType="caption-1">
                    Быстрый инспектор пульта · {selectedPipe.pv} / {selectedPipe.picket} ·{' '}
                    {selectedPipe.group}
                  </Typography>
                  <div className="toolbar-group">
                    <Typography styleType="title-3" weight="bold">
                      Труба {selectedPipe.label}
                    </Typography>
                    <Tag.StatusTag
                      status={statusMeta(selectedPipe.status).tagStatus}
                      variant="fill"
                      size="s"
                      closable={false}
                    >
                      {statusMeta(selectedPipe.status).label}
                    </Tag.StatusTag>
                  </div>
                  <Typography styleType="body-2">
                    {selectedPipe.recommendation} · Срок: {selectedPipe.dueDate} · Режим:{' '}
                    {selectedPipe.calcMode}
                  </Typography>
                  {selectedPipe.deviationText ? (
                    <InlineMessage
                      status="error"
                      type="colorful"
                      closable={false}
                      text={`Контроль CR-4: ${selectedPipe.deviationText}`}
                    />
                  ) : null}
                </div>
                <div className="field-stack">
                  <Typography styleType="subtitle-3" weight="bold">
                    Точки замера (углы CR-1) — клик по точке для правки CR-3
                  </Typography>
                  {selectedPipe.points.length > 0 ? (
                    <div className="points-card-grid">
                      {selectedPipe.points.map((v, idx) => (
                        <Button
                          key={idx}
                          htmlType="button"
                          size="s"
                          styleType={selectedPipe.editReasons[idx] ? 'primary' : 'secondary'}
                          onClick={() => setEditPointIdx(idx)}
                        >
                          Т.{idx + 1} ({(((idx + 0.5) * 360) / selectedPipe.points.length).toFixed(0)}
                          °): {v === null ? 'Н/Д' : v.toFixed(1)}
                        </Button>
                      ))}
                    </div>
                  ) : (
                    <Typography styleType="caption-1">Нет точек толщинометрии</Typography>
                  )}
                </div>
              </section>
            ) : null}
          </main>
        </div>

        <EditPointModal
          open={editPointIdx !== null}
          pipe={selectedPipe}
          pointIndex={editPointIdx}
          onClose={() => setEditPointIdx(null)}
          onSave={handleSavePoint}
        />

        <ExcelUploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} />
      </div>
    </ThemeProvider>
  )
}
