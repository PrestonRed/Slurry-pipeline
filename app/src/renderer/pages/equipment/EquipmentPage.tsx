import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, Checkbox, InlineMessage, Modal, Selector, Table, Tag, Typography } from 'svs-react-ui'
import type { TableColProps } from 'svs-react-ui'
import {
  ArrowLeftRightIconM,
  DeleteIconM,
  PencilIconM,
  PipesIconM,
  PlusIconM,
} from 'svs-react-ui/icons'
import type {
  EquipmentTreeDto,
  PipeStatusCode,
  PipeSummaryDto,
  RegulationPipelineSeedDto,
} from '@domain/types'
import { HierarchyObjectModal } from '@/features/manage-equipment/HierarchyObjectModal'
import { ClientApiError, slurryClient } from '@/shared/api/slurryClient'
import { statusMeta } from '@/shared/lib/format'

interface EquipmentNodeRow {
  rowKey: string
  level: 'pv' | 'line' | 'picket' | 'pipe'
  entityId: number
  name: string
  meta: string
  group: string
  status?: PipeStatusCode
  childCount: number
  pipeRef?: PipeSummaryDto
  pvId: number
  pvName: string
  lineId: number
  lineName: string
  picketId: number
  picketName: string
}

interface DragPayload {
  level: 'line' | 'picket' | 'pipe'
  rowKey: string
  entityId: number
  label: string
  pvId: number
  lineId: number
  picketId: number
}

export const EquipmentPage: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const [treeData, setTreeData] = useState<EquipmentTreeDto | null>(null)
  const [showSeed25, setShowSeed25] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [lastUndoToken, setLastUndoToken] = useState<string | null>(null)

  const [dragging, setDragging] = useState<DragPayload | null>(null)
  const [dropHoverKey, setDropHoverKey] = useState<string | null>(null)

  const [deleteGuard, setDeleteGuard] = useState<{
    level: 'pv' | 'line' | 'picket'
    id: number
    name: string
    pipesCount: number
    sampleLabels: string[]
  } | null>(null)
  const [cascadeConfirm, setCascadeConfirm] = useState(false)

  const [transferTarget, setTransferTarget] = useState<PipeSummaryDto | null>(null)
  const [transferDestPicketId, setTransferDestPicketId] = useState<string>('')

  const [modalState, setModalState] = useState<{
    open: boolean
    mode: 'add' | 'edit'
    defaultLevel: 'pv' | 'line' | 'picket' | 'pipe'
    preset?: { pv?: string; line?: string; picket?: string }
    editingPipe?: PipeSummaryDto | null
  }>({ open: false, mode: 'add', defaultLevel: 'pipe' })

  const loadTree = useCallback(async () => {
    setError('')
    try {
      const data = await slurryClient.getEquipmentTree()
      setTreeData(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить справочник оборудования.')
    }
  }, [])

  useEffect(() => {
    void loadTree()
  }, [loadTree])

  const { rows, picketOptions } = useMemo(() => {
    const out: EquipmentNodeRow[] = []
    const pkOpts: { label: string; value: string }[] = []
    if (!treeData) return { rows: out, picketOptions: pkOpts }

    for (const pv of treeData.pipelines) {
      out.push({
        rowKey: `pv-${pv.id}`,
        level: 'pv',
        entityId: pv.id,
        name: pv.name,
        meta: `Ду ${pv.diameter_mm} мм · Линий: ${pv.lines.length} · Труб: ${pv.pipes_count}`,
        group: '—',
        childCount: pv.pipes_count,
        pvId: pv.id,
        pvName: pv.name,
        lineId: 0,
        lineName: '',
        picketId: 0,
        picketName: '',
      })

      for (const ln of pv.lines) {
        out.push({
          rowKey: `line-${ln.id}`,
          level: 'line',
          entityId: ln.id,
          name: ln.name,
          meta: `Пикетов: ${ln.pickets.length} · Труб: ${ln.pipes_count}`,
          group: '—',
          childCount: ln.pipes_count,
          pvId: pv.id,
          pvName: pv.name,
          lineId: ln.id,
          lineName: ln.name,
          picketId: 0,
          picketName: '',
        })

        for (const pk of ln.pickets) {
          pkOpts.push({ label: `${pv.name} → ${ln.name} → ${pk.name}`, value: String(pk.id) })
          out.push({
            rowKey: `pk-${pk.id}`,
            level: 'picket',
            entityId: pk.id,
            name: pk.name,
            meta: `Труб в пикете: ${pk.pipes.length}`,
            group: '—',
            childCount: pk.pipes.length,
            pvId: pv.id,
            pvName: pv.name,
            lineId: ln.id,
            lineName: ln.name,
            picketId: pk.id,
            picketName: pk.name,
          })

          for (const pipe of pk.pipes) {
            const flags: string[] = []
            if (pipe.is_corner) flags.push('Угловая')
            if (pipe.is_crossing) flags.push('Переезд')
            if (pipe.is_bandage) flags.push('Бандаж')
            if (!pipe.is_measurable && !pipe.is_bandage) flags.push('Неизмеряемая')
            out.push({
              rowKey: `pipe-${pipe.id}`,
              level: 'pipe',
              entityId: pipe.id,
              name: `Труба ${pipe.label}`,
              meta: `L=${pipe.length_m ?? '—'} м${flags.length ? ` · ${flags.join(', ')}` : ''} · Замены/развороты: ${pipe.repairs_text.join(', ') || 'нет'}`,
              group: pipe.group_code,
              status: pipe.status.status_code,
              childCount: 0,
              pipeRef: pipe,
              pvId: pv.id,
              pvName: pv.name,
              lineId: ln.id,
              lineName: ln.name,
              picketId: pk.id,
              picketName: pk.name,
            })
          }
        }
      }
    }
    return { rows: out, picketOptions: pkOpts }
  }, [treeData])

  const canDropOnto = (drag: DragPayload | null, target: EquipmentNodeRow): boolean => {
    if (!drag || !canEdit || drag.rowKey === target.rowKey) return false
    if (drag.level === 'pipe' && target.level === 'picket') return drag.picketId !== target.entityId
    if (drag.level === 'picket' && target.level === 'line') return drag.lineId !== target.entityId
    if (drag.level === 'line' && target.level === 'pv') return drag.pvId !== target.entityId
    return false
  }

  const handleDrop = async (e: React.DragEvent, target: EquipmentNodeRow) => {
    e.preventDefault()
    setDropHoverKey(null)
    let payload = dragging
    if (!payload) {
      try {
        payload = JSON.parse(e.dataTransfer.getData('text/plain')) as DragPayload
      } catch {
        payload = null
      }
    }
    setDragging(null)
    if (!payload || !canDropOnto(payload, target)) return

    setError('')
    try {
      if (payload.level === 'pipe' && target.level === 'picket') {
        const res = await slurryClient.transferPipe(payload.entityId, target.entityId)
        setLastUndoToken(res.undo_token)
        setNotice(
          `${payload.label} перенесена в «${target.pvName} → ${target.lineName} → ${target.picketName}» с сохранением замеров и ремонтов.`,
        )
      } else if (payload.level === 'picket' && target.level === 'line') {
        const res = await slurryClient.movePicket(payload.entityId, target.entityId)
        setLastUndoToken(res.undo_token)
        setNotice(`Пикет «${payload.label}» перенесён в «${target.pvName} → ${target.lineName}».`)
      } else if (payload.level === 'line' && target.level === 'pv') {
        const res = await slurryClient.moveLine(payload.entityId, target.entityId)
        setLastUndoToken(res.undo_token)
        setNotice(`Линия «${payload.label}» перенесена в «${target.pvName}».`)
      }
      await loadTree()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка переноса объекта.')
    }
  }

  const handleDeleteClick = async (row: EquipmentNodeRow) => {
    setError('')
    try {
      await slurryClient.deleteNode(row.level, row.entityId, false)
      setNotice(`Объект «${row.name}» удалён.`)
      setLastUndoToken(null)
      await loadTree()
    } catch (err) {
      if (err instanceof ClientApiError && err.code === 'DELETE_HAS_CHILDREN' && row.level !== 'pipe') {
        setCascadeConfirm(false)
        setDeleteGuard({
          level: row.level,
          id: row.entityId,
          name: row.name,
          pipesCount: Number(err.details?.pipes_count ?? row.childCount),
          sampleLabels: Array.isArray(err.details?.sample_labels)
            ? (err.details.sample_labels as string[])
            : [],
        })
      } else {
        setError(err instanceof Error ? err.message : 'Ошибка удаления.')
      }
    }
  }

  const levelBadge = (level: EquipmentNodeRow['level']) => {
    if (level === 'pv') return { text: 'ПВ', status: 'edited' as const }
    if (level === 'line') return { text: 'Линия', status: 'neutral' as const }
    if (level === 'picket') return { text: 'Пикет', status: 'warning' as const }
    return { text: 'Труба', status: 'success' as const }
  }

  const seedCols: TableColProps<RegulationPipelineSeedDto>[] = [
    { name: 'name', title: 'Пульповод (Приложение 1 Регламента)', width: 220 },
    { name: 'diameter_mm', title: 'Диаметр', width: 110, render: (v) => `Ду ${String(v)} мм` },
    { name: 'section_description', title: 'Участок трассы' },
    {
      name: 'default_group_code',
      title: 'Базовая группа',
      width: 130,
      render: (v) => (
        <Tag.StatusTag status="neutral" variant="outline" size="s" closable={false}>
          {String(v)}
        </Tag.StatusTag>
      ),
    },
  ]

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}

      {notice ? (
        <InlineMessage
          status="success"
          type="colorful"
          closable={false}
          text={notice}
          afterContent={
            lastUndoToken ? (
              <Button
                htmlType="button"
                styleType="secondary"
                size="xs"
                onClick={async () => {
                  await slurryClient.undoMove(lastUndoToken)
                  setLastUndoToken(null)
                  setNotice('Последний перенос отменён.')
                  await loadTree()
                }}
              >
                Отменить перенос
              </Button>
            ) : undefined
          }
        />
      ) : null}

      <div className="surface-panel field-stack" style={{ gap: 12 }}>
        <div className="toolbar-row">
          <div>
            <Typography styleType="title-3" weight="bold">
              Справочник оборудования
            </Typography>
            <Typography styleType="caption-1">
              {canEdit
                ? 'Перетащите мышкой трубу на другой пикет, пикет на линию или линию на пульповод — история замеров сохранится'
                : 'Режим просмотра иерархии оборудования'}
            </Typography>
          </div>
          <div className="toolbar-group">
            <Button
              htmlType="button"
              styleType="secondary"
              size="m"
              beforeContent={<PipesIconM />}
              onClick={() => setShowSeed25((v) => !v)}
            >
              {showSeed25 ? 'Скрыть каталог 25 ПВ' : 'Каталог 25 ПВ из Регламента'}
            </Button>
            {canEdit ? (
              <>
                <Button
                  htmlType="button"
                  styleType="secondary"
                  size="m"
                  beforeContent={<PlusIconM />}
                  onClick={() => setModalState({ open: true, mode: 'add', defaultLevel: 'pv' })}
                >
                  + Узел иерархии
                </Button>
                <Button
                  htmlType="button"
                  styleType="primary"
                  size="m"
                  beforeContent={<PlusIconM />}
                  onClick={() => setModalState({ open: true, mode: 'add', defaultLevel: 'pipe' })}
                >
                  + Добавить трубу
                </Button>
              </>
            ) : null}
          </div>
        </div>

        <div className="table-scroll-x">
          <div className="eq-tree" role="treegrid" aria-label="Иерархия оборудования с перетаскиванием">
            <div className="eq-tree-head" role="row">
              <span>Иерархия (ПВ → Линия → Пикет → Труба)</span>
              <span>Параметры / Замены и развороты (М / Р)</span>
              <span>Группа</span>
              <span>Статус</span>
              <span>Действия</span>
            </div>

            {rows.map((row) => {
              const indent =
                row.level === 'pv' ? 0 : row.level === 'line' ? 14 : row.level === 'picket' ? 28 : 42
              const b = levelBadge(row.level)
              const isDraggable = canEdit && row.level !== 'pv'
              const isDraggingThis = dragging?.rowKey === row.rowKey
              const isDropHover = dropHoverKey === row.rowKey && canDropOnto(dragging, row)

              return (
                <div
                  key={row.rowKey}
                  role="row"
                  draggable={isDraggable}
                  onDragStart={(e) => {
                    if (!isDraggable || row.level === 'pv') {
                      e.preventDefault()
                      return
                    }
                    const payload: DragPayload = {
                      level: row.level,
                      rowKey: row.rowKey,
                      entityId: row.entityId,
                      label: row.name,
                      pvId: row.pvId,
                      lineId: row.lineId,
                      picketId: row.picketId,
                    }
                    e.dataTransfer.effectAllowed = 'move'
                    e.dataTransfer.setData('text/plain', JSON.stringify(payload))
                    setDragging(payload)
                  }}
                  onDragEnd={() => {
                    setDragging(null)
                    setDropHoverKey(null)
                  }}
                  onDragOver={(e) => {
                    if (canDropOnto(dragging, row)) {
                      e.preventDefault()
                      e.dataTransfer.dropEffect = 'move'
                      if (dropHoverKey !== row.rowKey) setDropHoverKey(row.rowKey)
                    }
                  }}
                  onDragLeave={() => {
                    if (dropHoverKey === row.rowKey) setDropHoverKey(null)
                  }}
                  onDrop={(e) => void handleDrop(e, row)}
                  className={[
                    'eq-tree-row',
                    isDraggable ? 'eq-tree-row--draggable' : '',
                    isDraggingThis ? 'eq-tree-row--dragging' : '',
                    isDropHover ? 'eq-tree-row--drop-target' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <div style={{ paddingLeft: indent, display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    {isDraggable ? (
                      <span className="eq-drag-handle" title="Потяните мышкой для переноса" aria-hidden="true">
                        ⋮⋮
                      </span>
                    ) : (
                      <span style={{ width: 18, flexShrink: 0 }} />
                    )}
                    <Tag.StatusTag status={b.status} variant="outline" size="s" closable={false}>
                      {b.text}
                    </Tag.StatusTag>
                    <Typography styleType="body-2" weight={row.level === 'pipe' ? 'regular' : 'semibold'}>
                      {row.name}
                    </Typography>
                    {isDropHover ? <span className="eq-drop-hint">Отпустите сюда</span> : null}
                  </div>

                  <Typography styleType="caption-1">{row.meta}</Typography>

                  <div>
                    {row.group !== '—' ? (
                      <Tag.StatusTag status="neutral" variant="outline" size="s" closable={false}>
                        {row.group}
                      </Tag.StatusTag>
                    ) : (
                      '—'
                    )}
                  </div>

                  <div>
                    {row.status ? (
                      <Tag.StatusTag
                        status={statusMeta(row.status).tagStatus}
                        variant="outline"
                        size="s"
                        closable={false}
                      >
                        {statusMeta(row.status).label}
                      </Tag.StatusTag>
                    ) : (
                      <Typography styleType="caption-1">{row.childCount} труб</Typography>
                    )}
                  </div>

                  <div>
                    {!canEdit ? (
                      <Typography styleType="caption-1">Только чтение</Typography>
                    ) : row.level === 'pipe' && row.pipeRef ? (
                      <div className="toolbar-group" style={{ gap: 4, flexWrap: 'nowrap' }}>
                        <Button
                          htmlType="button"
                          styleType="link"
                          size="xs"
                          beforeContent={<PencilIconM />}
                          onClick={() =>
                            setModalState({
                              open: true,
                              mode: 'edit',
                              defaultLevel: 'pipe',
                              editingPipe: row.pipeRef,
                            })
                          }
                        >
                          Правка
                        </Button>
                        <Button
                          htmlType="button"
                          styleType="link"
                          size="xs"
                          beforeContent={<ArrowLeftRightIconM />}
                          onClick={() => {
                            setTransferTarget(row.pipeRef!)
                            setTransferDestPicketId(String(row.pipeRef!.picket_id))
                          }}
                        >
                          Перенести
                        </Button>
                        <Button
                          htmlType="button"
                          styleType="link"
                          size="xs"
                          aria-label={`Удалить трубу ${row.pipeRef.label}`}
                          beforeContent={<DeleteIconM />}
                          onClick={() => void handleDeleteClick(row)}
                        />
                      </div>
                    ) : row.level === 'picket' ? (
                      <div className="toolbar-group" style={{ gap: 4, flexWrap: 'nowrap' }}>
                        <Button
                          htmlType="button"
                          styleType="link"
                          size="xs"
                          beforeContent={<PlusIconM />}
                          onClick={() =>
                            setModalState({
                              open: true,
                              mode: 'add',
                              defaultLevel: 'pipe',
                              preset: { pv: row.pvName, line: row.lineName, picket: row.picketName },
                            })
                          }
                        >
                          + Труба
                        </Button>
                        <Button
                          htmlType="button"
                          styleType="link"
                          size="xs"
                          beforeContent={<DeleteIconM />}
                          onClick={() => void handleDeleteClick(row)}
                        >
                          Удалить
                        </Button>
                      </div>
                    ) : (
                      <Button
                        htmlType="button"
                        styleType="link"
                        size="xs"
                        beforeContent={<PlusIconM />}
                        onClick={() =>
                          setModalState({
                            open: true,
                            mode: 'add',
                            defaultLevel: row.level === 'pv' ? 'line' : 'picket',
                            preset: { pv: row.pvName, line: row.lineName || 'Линия 1' },
                          })
                        }
                      >
                        {row.level === 'pv' ? '+ Линия' : '+ Пикет'}
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {showSeed25 && treeData ? (
        <div className="surface-panel field-stack" style={{ gap: 12 }}>
          <div className="toolbar-row">
            <Typography styleType="subtitle-1" weight="bold">
              Стартовый перечень 25 пульповодов (Приложение 1 Регламента УПКиО)
            </Typography>
            <Tag.StatusTag status="edited" variant="outline" size="m" closable={false}>
              {treeData.regulation_catalog.length} ниток ПВ
            </Tag.StatusTag>
          </div>
          <div className="table-scroll-x">
            <Table<RegulationPipelineSeedDto>
              cols={seedCols}
              data={treeData.regulation_catalog}
              keyName="id"
              hiddenHeader
              hiddenFooter
              size="s"
              width="100%"
            />
          </div>
        </div>
      ) : null}

      <Modal
        open={Boolean(deleteGuard)}
        onClose={() => setDeleteGuard(null)}
        title={`Удаление узла «${deleteGuard?.name ?? ''}»`}
        width={560}
        footer={
          <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
            <Button htmlType="button" styleType="secondary" size="m" onClick={() => setDeleteGuard(null)}>
              Отмена
            </Button>
            <Button
              htmlType="button"
              styleType="primary"
              size="m"
              disabled={!cascadeConfirm}
              onClick={async () => {
                if (!deleteGuard) return
                await slurryClient.deleteNode(deleteGuard.level, deleteGuard.id, true)
                setNotice(
                  `Выполнено каскадное удаление узла «${deleteGuard.name}» (${deleteGuard.pipesCount} труб).`,
                )
                setDeleteGuard(null)
                await loadTree()
              }}
            >
              Подтвердить каскадное удаление
            </Button>
          </div>
        }
      >
        <div className="field-stack" style={{ gap: 12 }}>
          <InlineMessage
            status="error"
            type="colorful"
            closable={false}
            text={`Обычное удаление запрещено: внутри «${deleteGuard?.name ?? ''}» находятся вложенные трубы (${deleteGuard?.pipesCount ?? 0} шт.: ${deleteGuard?.sampleLabels.join(', ') ?? ''}).`}
          />
          <Typography styleType="body-2">
            Сначала перетащите трубы в другой пикет (вся история замеров и ремонтов сохранится), либо явно подтвердите каскадное удаление.
          </Typography>
          <Checkbox checked={cascadeConfirm} onChange={(c) => setCascadeConfirm(c)}>
            Подтверждаю каскадное удаление узла и всех вложенных труб
          </Checkbox>
        </div>
      </Modal>

      <Modal
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title={`Перенос трубы ${transferTarget?.label ?? ''}`}
        width={520}
        footer={
          <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
            <Button htmlType="button" styleType="secondary" size="m" onClick={() => setTransferTarget(null)}>
              Отмена
            </Button>
            <Button
              htmlType="button"
              styleType="primary"
              size="m"
              onClick={async () => {
                if (!transferTarget || !transferDestPicketId) return
                const res = await slurryClient.transferPipe(
                  transferTarget.id,
                  Number(transferDestPicketId),
                )
                setLastUndoToken(res.undo_token)
                setNotice(`Труба ${transferTarget.label} перенесена с сохранением истории замеров и ремонтов.`)
                setTransferTarget(null)
                await loadTree()
              }}
            >
              Перенести трубу
            </Button>
          </div>
        }
      >
        <div className="field-stack" style={{ gap: 14 }}>
          <InlineMessage
            status="info"
            type="colorful"
            closable={false}
            text="При переносе трубы все исторические замеры, ручные правки и записи ремонтов полностью сохраняются."
          />
          <div className="modal-field">
            <span className="modal-field__label">Целевой пикет</span>
            <Selector
              size="m"
              width="100%"
              value={transferDestPicketId}
              items={picketOptions}
              onChange={(v) => setTransferDestPicketId(String(v))}
            />
          </div>
        </div>
      </Modal>

      <HierarchyObjectModal
        open={modalState.open}
        mode={modalState.mode}
        defaultLevel={modalState.defaultLevel}
        preset={modalState.preset}
        editingPipe={modalState.editingPipe}
        onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
        onSubmitAdd={async (input) => {
          await slurryClient.createObject(input)
          setNotice(`Объект «${input.pipe_label}» добавлен в иерархию.`)
          await loadTree()
        }}
        onSubmitEdit={async (input) => {
          await slurryClient.updatePipe(input)
          setNotice(`Атрибуты трубы «${input.label}» обновлены.`)
          await loadTree()
        }}
      />
    </div>
  )
}
