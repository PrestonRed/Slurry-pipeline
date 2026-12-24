import React, { useMemo, useState } from 'react'
import {
  Badge,
  Button,
  EmptyContent,
  ICK_THEME,
  InlineMessage,
  NavigationBar,
  ProgressBar,
  Selector,
  SideMenu,
  Table,
  Tag,
  ThemeProvider,
  Typography,
} from 'svs-react-ui'
import type { SideMenuGroup, TableColProps } from 'svs-react-ui'
import {
  BookIconM,
  CardUploadIconM,
  ChartBarIconM,
  ChartSquareBarIconM,
} from 'svs-react-ui/icons'
import {
  INITIAL_PIPES,
  PIPE_STATUS,
  recalculatePipe,
  statusMeta,
  type PipeRecord,
} from '../data/mockPipes'
import { PolarSectionSvg } from '../components/PolarSectionSvg'
import { EditPointModal, ExcelUploadModal } from '../components/SharedModals'

export const Variant3PicketTrack: React.FC = () => {
  const [pipes, setPipes] = useState<PipeRecord[]>(INITIAL_PIPES)
  const [selectedPv, setSelectedPv] = useState('ПВ 1')
  const [selectedPicket, setSelectedPicket] = useState('ПК 0 (Стена ПНС)')
  const [selectedPipeId, setSelectedPipeId] = useState('p1')
  const [editPointIdx, setEditPointIdx] = useState<number | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)

  const pvPipes = useMemo(
    () => pipes.filter((p) => p.pv === selectedPv),
    [pipes, selectedPv],
  )

  const pickets = useMemo(() => {
    const map = new Map<string, PipeRecord[]>()
    for (const p of pvPipes) {
      const list = map.get(p.picket) ?? []
      list.push(p)
      map.set(p.picket, list)
    }
    return Array.from(map.entries()).map(([name, items]) => ({ name, items }))
  }, [pvPipes])

  const activePicketObj = useMemo(
    () => pickets.find((pk) => pk.name === selectedPicket) ?? pickets[0] ?? null,
    [pickets, selectedPicket],
  )

  const activePipe = useMemo(
    () =>
      activePicketObj?.items.find((p) => p.id === selectedPipeId) ??
      activePicketObj?.items[0] ??
      null,
    [activePicketObj, selectedPipeId],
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

  const sideMenuData: SideMenuGroup[] = [
    {
      key: 'main',
      label: 'Контроль трассы',
      items: [
        {
          key: 'track',
          title: 'Карта трассы пикетов',
          description: 'Визуальная схема участка',
          icon: <ChartSquareBarIconM />,
        },
        {
          key: 'upload',
          title: 'Загрузка Excel',
          description: 'Импорт замеров FR-6',
          icon: <CardUploadIconM />,
        },
        {
          key: 'dicts',
          title: 'Справочники износа',
          description: 'Пороги и профили CR-2/5/6',
          icon: <ChartBarIconM />,
        },
        {
          key: 'equip',
          title: 'Реестр 24 ПВ',
          description: 'Приложение 1 Регламента',
          icon: <BookIconM />,
        },
      ],
    },
  ]

  const picketCols: TableColProps<PipeRecord>[] = useMemo(
    () => [
      {
        name: 'label',
        title: 'Труба',
        width: 160,
        render: (_v, row) => (
          <div className="flags-wrap">
            <Typography styleType="body-2" weight="semibold">
              {row.label}
            </Typography>
            {row.isCorner ? (
              <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
                Угловая
              </Tag.StatusTag>
            ) : null}
            {row.deviationText ? (
              <Tag.StatusTag status="error" variant="fill" size="s" closable={false}>
                ! CR-4
              </Tag.StatusTag>
            ) : null}
          </div>
        ),
      },
      {
        name: 'status',
        title: 'Статус',
        width: 140,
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
        width: 90,
        render: (v) => (v !== null ? `${Number(v).toFixed(1)}` : '—'),
      },
      { name: 'dueDate', title: 'Срок ТОиР', width: 110 },
      { name: 'calcMode', title: 'Режим CR-6' },
    ],
    [],
  )

  const okPct = Math.round(
    (pvPipes.filter((p) => p.status === PIPE_STATUS.OPERATE).length / Math.max(1, pvPipes.length)) *
      100,
  )

  return (
    <ThemeProvider theme={ICK_THEME}>
      <div className="app-root">
        <div className="app-shell-with-sidebar">
          <div className="sidebar-rail sidebar-rail--light">
            <SideMenu
              data={sideMenuData}
              defaultSelectedKeys={['track']}
              showToggle
              closeText="Свернуть"
              width={232}
              onItemClick={(item) => {
                if (item.key === 'upload') setUploadOpen(true)
              }}
            />
          </div>

          <div className="app-main-col">
            <div className="nav-bar-wrap">
              <NavigationBar
                items={[
                  { title: 'Пульпопроводы', path: 'index.html' },
                  { title: 'Вариант 3 · Карта трассы (ICK_THEME)' },
                ]}
                caption="Встроенная тема ICK_THEME из svs-react-ui@13.5.0"
                title="Линейная схема участка пульпопровода"
                rightContent={
                  <div className="toolbar-group">
                    <Selector
                      width={270}
                      size="m"
                      value={selectedPv}
                      items={[
                        { label: 'ПВ 1 · Линия 1 (Пилот ПК 0–6)', value: 'ПВ 1' },
                        {
                          label: 'ПВ 2 распределительный · Линия 2',
                          value: 'ПВ 2 распределительный',
                        },
                      ]}
                      onChange={(val) => {
                        const nextPv = String(val)
                        setSelectedPv(nextPv)
                        const first = pipes.find((p) => p.pv === nextPv)
                        if (first) {
                          setSelectedPicket(first.picket)
                          setSelectedPipeId(first.id)
                        }
                      }}
                    />
                    <Button
                      htmlType="button"
                      styleType="secondary"
                      size="m"
                      beforeContent={<CardUploadIconM />}
                      onClick={() => setUploadOpen(true)}
                    >
                      Excel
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

            <main className="app-content">
              <section className="surface-panel field-stack" style={{ gap: 10 }}>
                <div className="toolbar-row">
                  <div>
                    <Typography styleType="subtitle-1" weight="bold" color="#111111">
                      Трасса по направлению потока пульпы → ({selectedPv})
                    </Typography>
                    <div>
                      <Typography styleType="caption-1">
                        Нажмите на пикет или отдельный сегмент трубы, чтобы синхронизировать таблицу и
                        инспектор точек ниже
                      </Typography>
                    </div>
                  </div>
                  <div style={{ width: 220 }}>
                    <Typography styleType="caption-2">
                      Доля труб в норме на участке: {okPct}%
                    </Typography>
                    <ProgressBar progress={okPct} />
                  </div>
                </div>

                <div className="track-scroll">
                  <div className="track-row">
                    {pickets.map((pk) => {
                      const isActivePk = activePicketObj?.name === pk.name
                      return (
                        <div
                          key={pk.name}
                          className={`picket-card ${isActivePk ? 'picket-card--active' : ''}`}
                          onClick={() => {
                            setSelectedPicket(pk.name)
                            setSelectedPipeId(pk.items[0].id)
                          }}
                        >
                          <div className="toolbar-row">
                            <Typography styleType="subtitle-3" weight="bold">
                              {pk.name}
                            </Typography>
                            <Typography styleType="caption-2">{pk.items.length} эл.</Typography>
                          </div>
                          <div className="pipe-chain">
                            {pk.items.map((pipe) => {
                              const meta = statusMeta(pipe.status)
                              const isSel = activePipe?.id === pipe.id
                              return (
                                <Button
                                  key={pipe.id}
                                  htmlType="button"
                                  size="xs"
                                  styleType={isSel ? 'primary' : 'secondary'}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setSelectedPicket(pk.name)
                                    setSelectedPipeId(pipe.id)
                                  }}
                                >
                                  <Badge
                                    status={meta.badgeStatus}
                                    indicator="dot"
                                    text={`${pipe.label}${pipe.minThickness !== null ? ` · ${pipe.minThickness.toFixed(1)}` : ''}`}
                                  />
                                </Button>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </section>

              <div className="two-col-grid">
                <section className="surface-panel field-stack" style={{ gap: 10 }}>
                  <div className="toolbar-row">
                    <Typography styleType="subtitle-2" weight="bold" color="#111111">
                      Состав пикета: {activePicketObj?.name ?? '—'}
                    </Typography>
                    <Typography styleType="caption-1">
                      Замена:{' '}
                      {activePicketObj?.items.filter((x) => x.status === PIPE_STATUS.REPLACE).length ??
                        0}{' '}
                      · Разворот:{' '}
                      {activePicketObj?.items.filter((x) => x.status === PIPE_STATUS.TURN).length ?? 0}
                    </Typography>
                  </div>
                  <Table<PipeRecord>
                    cols={picketCols}
                    data={activePicketObj?.items ?? []}
                    keyName="id"
                    hiddenHeader
                    hiddenFooter
                    size="s"
                    width="100%"
                    columnActions={{
                      title: '',
                      width: 95,
                      buttons: [
                        {
                          title: 'Выбрать',
                          styleType: 'secondary',
                          size: 'xs',
                          onClick: (row) => setSelectedPipeId((row as PipeRecord).id),
                        },
                      ],
                    }}
                  />
                </section>

                <section className="surface-panel field-stack" style={{ gap: 12 }}>
                  {activePipe ? (
                    <>
                      <div className="toolbar-row">
                        <div>
                          <Typography styleType="caption-1">
                            {activePipe.picket} · Группа {activePipe.group} · Длина {activePipe.lengthM} м
                          </Typography>
                          <div>
                            <Typography styleType="title-3" weight="bold" color="#111111">
                              Труба {activePipe.label}
                            </Typography>
                          </div>
                        </div>
                        <Tag.StatusTag
                          status={statusMeta(activePipe.status).tagStatus}
                          variant="fill"
                          size="m"
                          closable={false}
                        >
                          {statusMeta(activePipe.status).label}
                        </Tag.StatusTag>
                      </div>

                      {activePipe.deviationText ? (
                        <InlineMessage
                          status="error"
                          type="colorful"
                          closable={false}
                          text={`Отклонение CR-4: ${activePipe.deviationText}`}
                        />
                      ) : null}

                      <InlineMessage
                        status="info"
                        type="colorful"
                        closable={false}
                        text={`${activePipe.recommendation} · Срок: ${activePipe.dueDate} · Режим: ${activePipe.calcMode} (${activePipe.rateText})`}
                      />

                      {activePipe.points.length > 0 ? (
                        <>
                          <div className="polar-layout">
                            <PolarSectionSvg pipe={activePipe} size={185} />
                            <div className="field-stack">
                              <Typography styleType="subtitle-3" weight="bold" color="#111111">
                                Контрольные точки (клик = правка CR-3)
                              </Typography>
                              <div className="points-card-grid">
                                {activePipe.points.map((v, idx) => (
                                  <Button
                                    key={idx}
                                    htmlType="button"
                                    size="s"
                                    styleType={activePipe.editReasons[idx] ? 'primary' : 'secondary'}
                                    onClick={() => setEditPointIdx(idx)}
                                  >
                                    Т.{idx + 1}: {v === null ? 'Н/Д' : v.toFixed(1)}
                                  </Button>
                                ))}
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <EmptyContent title="Замеры по окружности отсутствуют" />
                      )}
                    </>
                  ) : (
                    <EmptyContent title="Выберите трубу на схеме трассы" />
                  )}
                </section>
              </div>
            </main>
          </div>
        </div>

        <EditPointModal
          open={editPointIdx !== null}
          pipe={activePipe}
          pointIndex={editPointIdx}
          onClose={() => setEditPointIdx(null)}
          onSave={handleSavePoint}
        />

        <ExcelUploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} />
      </div>
    </ThemeProvider>
  )
}
