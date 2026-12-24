import React, { useMemo, useState } from 'react'
import {
  Badge,
  Button,
  Checkbox,
  DefaultThemeProvider,
  Divider,
  EmptyContent,
  InlineMessage,
  Input,
  InputNumber,
  NavigationBar,
  Splitter,
  Switch,
  Table,
  Tag,
  TreeMenu,
  Typography,
} from 'svs-react-ui'
import type { TableColProps, TreeMenuPropItem } from 'svs-react-ui'
import { CardUploadIconM } from 'svs-react-ui/icons'
import {
  INITIAL_PIPES,
  PIPE_STATUS,
  recalculatePipe,
  statusMeta,
  type PipeRecord,
} from '../data/mockPipes'
import { PolarSectionSvg } from '../components/PolarSectionSvg'
import { ExcelUploadModal } from '../components/SharedModals'

interface PointRow {
  id: string
  idx: number
  point: string
  angle: string
  val: string
  orig: string
  src: string
}

export const Variant2SplitterTree: React.FC = () => {
  const [pipes, setPipes] = useState<PipeRecord[]>(INITIAL_PIPES)
  const [pilotOnly, setPilotOnly] = useState(true)
  const [filterChip, setFilterChip] = useState<'all' | 'replace' | 'turn' | 'dev' | 'hist'>('all')
  const [selectedId, setSelectedId] = useState('p1')
  const [uploadOpen, setUploadOpen] = useState(false)

  // Inline CR-3 editor state
  const [editingIdx, setEditingIdx] = useState<number | null>(null)
  const [editVal, setEditVal] = useState<number | null>(null)
  const [editNoAccess, setEditNoAccess] = useState(false)
  const [editReason, setEditReason] = useState('')
  const [editErr, setEditErr] = useState('')

  const visiblePipes = useMemo(
    () =>
      pipes.filter((p) => {
        if (pilotOnly && !p.pilot) return false
        if (filterChip === 'replace') return p.status === PIPE_STATUS.REPLACE
        if (filterChip === 'turn') return p.status === PIPE_STATUS.TURN
        if (filterChip === 'dev') return Boolean(p.deviationText)
        if (filterChip === 'hist') return p.isHistorical
        return true
      }),
    [pipes, pilotOnly, filterChip],
  )

  const treeItems: TreeMenuPropItem[] = useMemo(() => {
    const pvMap = new Map<string, Map<string, PipeRecord[]>>()
    for (const p of visiblePipes) {
      if (!pvMap.has(p.pv)) pvMap.set(p.pv, new Map())
      const pkMap = pvMap.get(p.pv)!
      const list = pkMap.get(p.picket) ?? []
      list.push(p)
      pkMap.set(p.picket, list)
    }

    const result: TreeMenuPropItem[] = []
    for (const [pvName, pkMap] of pvMap.entries()) {
      const pkChildren: TreeMenuPropItem[] = []
      for (const [pkName, pkPipes] of pkMap.entries()) {
        pkChildren.push({
          key: `pk-${pvName}-${pkName}`,
          label: `${pkName} (${pkPipes.length})`,
          searchKeywords: `${pvName} ${pkName}`,
          defaultOpened: true,
          children: pkPipes.map((pipe) => {
            const meta = statusMeta(pipe.status)
            return {
              key: pipe.id,
              searchKeywords: `${pipe.label} ${pipe.picket} ${pipe.pv}`,
              label: (
                <div className="toolbar-row" style={{ width: '100%' }}>
                  <Badge status={meta.badgeStatus} indicator="dot" text={pipe.label} />
                  <Typography styleType="caption-1" weight="semibold">
                    {pipe.minThickness !== null ? `${pipe.minThickness.toFixed(1)} мм` : '—'}
                  </Typography>
                </div>
              ),
            }
          }),
        })
      }
      result.push({
        key: `pv-${pvName}`,
        label: pvName,
        searchKeywords: pvName,
        defaultOpened: true,
        children: pkChildren,
      })
    }
    return result
  }, [visiblePipes])

  const selectedPipe = useMemo(
    () => pipes.find((p) => p.id === selectedId) ?? visiblePipes[0] ?? null,
    [pipes, selectedId, visiblePipes],
  )

  const startEdit = (idx: number) => {
    if (!selectedPipe) return
    const v = selectedPipe.points[idx]
    setEditingIdx(idx)
    setEditNoAccess(v === null)
    setEditVal(v)
    setEditReason(selectedPipe.editReasons[idx] ?? '')
    setEditErr('')
  }

  const applyEdit = () => {
    if (!selectedPipe || editingIdx === null) return
    if (!editReason.trim()) {
      setEditErr('Причина корректировки обязательна для аудита CR-3.')
      return
    }
    setPipes((prev) =>
      prev.map((p) => {
        if (p.id !== selectedPipe.id) return p
        const nextPts = [...p.points]
        nextPts[editingIdx] = editNoAccess ? null : editVal
        return recalculatePipe({
          ...p,
          points: nextPts,
          editReasons: { ...p.editReasons, [editingIdx]: editReason.trim() },
        })
      }),
    )
    setEditingIdx(null)
    setEditErr('')
  }

  const pointRows: PointRow[] = useMemo(() => {
    if (!selectedPipe) return []
    const count = selectedPipe.points.length
    return selectedPipe.points.map((v, idx) => ({
      id: `p-${idx}`,
      idx,
      point: `Т.${idx + 1}`,
      angle: `${(((idx + 0.5) * 360) / count).toFixed(1)}°`,
      val: v === null ? 'Нет доступа' : `${v.toFixed(1)} мм`,
      orig:
        selectedPipe.origPoints[idx] === null
          ? 'Нет доступа'
          : `${selectedPipe.origPoints[idx].toFixed(1)} мм`,
      src: selectedPipe.editReasons[idx]
        ? `Ручная: ${selectedPipe.editReasons[idx]}`
        : 'Импорт Excel',
    }))
  }, [selectedPipe])

  const pointCols: TableColProps<PointRow>[] = useMemo(
    () => [
      { name: 'point', title: 'Точка', width: 70 },
      { name: 'angle', title: 'Угол CR-1', width: 85 },
      { name: 'val', title: 'Текущее', width: 105 },
      { name: 'orig', title: 'Исходное', width: 105 },
      { name: 'src', title: 'Источник' },
    ],
    [],
  )

  return (
    <DefaultThemeProvider>
      <div className="app-root">
        <div className="nav-bar-wrap">
          <NavigationBar
            items={[
              { title: 'Пульпопроводы', path: 'index.html' },
              { title: 'Вариант 2 · Split-View' },
            ]}
            caption="Инженерный Split-View (TreeMenu + Splitter · svs-react-ui@13.5.0)"
            title="Контроль износа пульпопроводов"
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

        <div className="splitter-host">
          <Splitter orientation="vertical" resizable draggerIcon="dots">
            <Splitter.Panel defaultSize="34%" min="280px" max="55%">
              <div className="pane-scroll" style={{ background: 'var(--theme-background-primary, #fff)' }}>
                <div className="flags-wrap">
                  <Tag.CheckableTag
                    checked={filterChip === 'all'}
                    size="m"
                    onChange={() => setFilterChip('all')}
                  >
                    Все
                  </Tag.CheckableTag>
                  <Tag.CheckableTag
                    checked={filterChip === 'replace'}
                    size="m"
                    onChange={() => setFilterChip('replace')}
                  >
                    Замена
                  </Tag.CheckableTag>
                  <Tag.CheckableTag
                    checked={filterChip === 'turn'}
                    size="m"
                    onChange={() => setFilterChip('turn')}
                  >
                    Разворот
                  </Tag.CheckableTag>
                  <Tag.CheckableTag
                    checked={filterChip === 'dev'}
                    size="m"
                    onChange={() => setFilterChip('dev')}
                  >
                    Отклонения CR-4
                  </Tag.CheckableTag>
                  <Tag.CheckableTag
                    checked={filterChip === 'hist'}
                    size="m"
                    onChange={() => setFilterChip('hist')}
                  >
                    МНК CR-6
                  </Tag.CheckableTag>
                </div>

                <TreeMenu
                  title="Иерархия ПВ → Пикет → Труба"
                  items={treeItems}
                  showHeader
                  showSearch
                  width="100%"
                  selectedKey={selectedPipe?.id}
                  onSelect={(key) => {
                    const str = String(key)
                    if (pipes.some((p) => p.id === str)) {
                      setSelectedId(str)
                      setEditingIdx(null)
                    }
                  }}
                />
              </div>
            </Splitter.Panel>

            <Splitter.Panel defaultSize="66%" min="420px">
              <div className="pane-scroll">
                {selectedPipe ? (
                  <>
                    <div className="surface-panel field-stack" style={{ gap: 12 }}>
                      <div className="toolbar-row">
                        <div>
                          <Typography styleType="caption-1">
                            {selectedPipe.pv} / {selectedPipe.line} / {selectedPipe.picket} · Группа{' '}
                            {selectedPipe.group} · Длина {selectedPipe.lengthM} м
                          </Typography>
                          <div className="toolbar-group" style={{ marginTop: 4 }}>
                            <Typography styleType="title-2" weight="bold">
                              Труба {selectedPipe.label}
                            </Typography>
                            <Tag.StatusTag
                              status={statusMeta(selectedPipe.status).tagStatus}
                              variant="fill"
                              size="m"
                              closable={false}
                            >
                              {statusMeta(selectedPipe.status).label}
                            </Tag.StatusTag>
                            <Tag.StatusTag status="edited" variant="outline" size="m" closable={false}>
                              {selectedPipe.calcMode}
                            </Tag.StatusTag>
                          </div>
                        </div>
                      </div>

                      <div className="kpi-grid-4">
                        <div className="meta-cell">
                          <Typography styleType="caption-2">Рекомендация ТОиР</Typography>
                          <div>
                            <Typography styleType="subtitle-3" weight="bold">
                              {selectedPipe.recommendation}
                            </Typography>
                          </div>
                        </div>
                        <div className="meta-cell">
                          <Typography styleType="caption-2">Мин. толщина</Typography>
                          <div>
                            <Typography styleType="title-3" weight="bold">
                              {selectedPipe.minThickness !== null
                                ? `${selectedPipe.minThickness.toFixed(1)} мм`
                                : '—'}
                            </Typography>
                          </div>
                        </div>
                        <div className="meta-cell">
                          <Typography styleType="caption-2">Остаток / Срок</Typography>
                          <div>
                            <Typography styleType="subtitle-3" weight="bold">
                              {selectedPipe.remainingMonths ?? '—'} мес. · {selectedPipe.dueDate}
                            </Typography>
                          </div>
                        </div>
                        <div className="meta-cell">
                          <Typography styleType="caption-2">Скорость износа</Typography>
                          <div>
                            <Typography styleType="subtitle-3" weight="bold">
                              {selectedPipe.rateText}
                            </Typography>
                          </div>
                        </div>
                      </div>

                      {selectedPipe.deviationText ? (
                        <InlineMessage
                          status="error"
                          type="colorful"
                          closable={false}
                          text={`Контроль адекватности (CR-4): ${selectedPipe.deviationText}`}
                        />
                      ) : null}
                      {selectedPipe.calcNote ? (
                        <InlineMessage
                          status="info"
                          type="colorful"
                          closable={false}
                          text={`Пояснение расчёта: ${selectedPipe.calcNote}. История ремонтов: ${selectedPipe.repairs.join(', ') || 'нет'}.`}
                        />
                      ) : null}
                    </div>

                    <div className="surface-panel">
                      <div className="polar-layout">
                        <div style={{ textAlign: 'center' }}>
                          {selectedPipe.points.length > 0 ? (
                            <PolarSectionSvg pipe={selectedPipe} size={210} />
                          ) : (
                            <EmptyContent title="Нет замеров" />
                          )}
                          <Typography styleType="caption-2">
                            Сетка CR-1 (полшага) + секторы CR-2
                          </Typography>
                        </div>

                        <div className="field-stack" style={{ gap: 10 }}>
                          <Typography styleType="subtitle-2" weight="bold">
                            Таблица замеров от {selectedPipe.measuredAt} (встроенная правка CR-3)
                          </Typography>
                          {selectedPipe.points.length > 0 ? (
                            <Table<PointRow>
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
                                    onClick: (row) => startEdit((row as PointRow).idx),
                                  },
                                ],
                              }}
                            />
                          ) : (
                            <EmptyContent title="Замеры по окружности не предусмотрены" />
                          )}

                          {editingIdx !== null ? (
                            <>
                              <Divider />
                              <div className="surface-panel field-stack" style={{ gap: 10 }}>
                                <Typography styleType="subtitle-3" weight="bold">
                                  Правка точки Т.{editingIdx + 1} (CR-3)
                                </Typography>
                                <div className="toolbar-group">
                                  <InputNumber
                                    value={editNoAccess ? null : editVal}
                                    step={0.1}
                                    min={0}
                                    max={40}
                                    disabled={editNoAccess}
                                    onChange={(v) => setEditVal(typeof v === 'number' ? v : null)}
                                  />
                                  <Checkbox checked={editNoAccess} onChange={setEditNoAccess}>
                                    Нет доступа
                                  </Checkbox>
                                  <Input
                                    value={editReason}
                                    placeholder="Обязательная причина правки *"
                                    size="m"
                                    onChange={(e) => setEditReason(e.target.value)}
                                  />
                                  <Button
                                    htmlType="button"
                                    styleType="primary"
                                    size="m"
                                    onClick={applyEdit}
                                  >
                                    Сохранить
                                  </Button>
                                  <Button
                                    htmlType="button"
                                    styleType="secondary"
                                    size="m"
                                    onClick={() => setEditingIdx(null)}
                                  >
                                    Отмена
                                  </Button>
                                </div>
                                {editErr ? (
                                  <InlineMessage
                                    status="error"
                                    type="colorful"
                                    closable={false}
                                    text={editErr}
                                  />
                                ) : null}
                              </div>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <EmptyContent title="Выберите трубу в дереве слева" />
                )}
              </div>
            </Splitter.Panel>
          </Splitter>
        </div>

        <ExcelUploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} />
      </div>
    </DefaultThemeProvider>
  )
}
