import React, { useMemo, useState } from 'react'
import {
  Button,
  Checkbox,
  Divider,
  InlineMessage,
  Input,
  InputNumber,
  Modal,
  Selector,
  Steps,
  Switch,
  Table,
  Tag,
  Typography,
  Upload,
} from 'svs-react-ui'
import type { TableColProps } from 'svs-react-ui'
import {
  ArrowLeftRightIconM,
  CheckIconM,
  DeleteIconM,
  PencilIconM,
  PipesIconM,
  PlusIconM,
  UploadIconM,
} from 'svs-react-ui/icons'
import {
  PIPE_STATUS,
  REGULATION_PIPELINES,
  statusMeta,
  type PipeRecord,
} from '../data/mockPipes'

export type UserRole = 'admin' | 'editor' | 'viewer'

/* =========================================================================
   1. ЗАГРУЗКА EXCEL
   ========================================================================= */

interface UploadLogRow {
  id: string
  date: string
  file: string
  user: string
  sheets: string
  loaded: number
  skipped: number
  deviations: number
  status: 'success' | 'partial'
}

const INITIAL_UPLOAD_LOGS: UploadLogRow[] = [
  {
    id: 'u1',
    date: '19.08.2025 14:22',
    file: 'Замеры_пульповодов_2025_август.xlsx',
    user: 'Иванов А.С.',
    sheets: '23 из 25 (2 пропущено)',
    loaded: 9842,
    skipped: 14,
    deviations: 2,
    status: 'partial',
  },
  {
    id: 'u2',
    date: '21.08.2024 11:05',
    file: 'Замеры_пульповодов_2024_архив.xlsx',
    user: 'Иванов А.С.',
    sheets: '23 из 23',
    loaded: 9610,
    skipped: 0,
    deviations: 0,
    status: 'success',
  },
  {
    id: 'u3',
    date: '18.08.2023 16:40',
    file: 'Замеры_пульповодов_2023_архив.xlsx',
    user: 'Петров Д.В.',
    sheets: '22 из 23 (1 пропущен)',
    loaded: 9405,
    skipped: 5,
    deviations: 1,
    status: 'partial',
  },
]

export const UploadScreen: React.FC<{ role: UserRole }> = ({ role }) => {
  const canEdit = role !== 'viewer'
  const [step, setStep] = useState(0)
  const [overwriteManual, setOverwriteManual] = useState(true)
  const [autoCreatePv, setAutoCreatePv] = useState(true)
  const [logs, setLogs] = useState<UploadLogRow[]>(INITIAL_UPLOAD_LOGS)

  const handleSimulateUpload = () => {
    setStep(2)
    setLogs((prev) => [
      {
        id: `u-${Date.now()}`,
        date: '10.12.2026 21:40',
        file: 'Замеры_ПВ1_ПВ2_цех_2026.xlsx',
        user: role === 'admin' ? 'Иванов А.С.' : 'Петров Д.В.',
        sheets: '23 из 25 (пропущены «накопит таблица», «ПВ № 12»)',
        loaded: 9868,
        skipped: 3,
        deviations: 2,
        status: 'partial',
      },
      ...prev,
    ])
  }

  const logCols: TableColProps<UploadLogRow>[] = [
    { name: 'date', title: 'Дата', width: 135 },
    {
      name: 'file',
      title: 'Файл Excel',
      width: 245,
      render: (v) => (
        <Typography styleType="body-2" weight="semibold">
          {String(v)}
        </Typography>
      ),
    },
    { name: 'user', title: 'Загрузил', width: 120 },
    { name: 'sheets', title: 'Листы', width: 175 },
    { name: 'loaded', title: 'Строк', width: 70 },
    {
      name: 'deviations',
      title: 'Отклонения',
      width: 95,
      render: (v) =>
        Number(v) > 0 ? (
          <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
            {String(v)} откл.
          </Tag.StatusTag>
        ) : (
          <Tag.StatusTag status="success" variant="outline" size="s" closable={false}>
            0
          </Tag.StatusTag>
        ),
    },
    {
      name: 'status',
      title: 'Статус',
      width: 105,
      render: (v) => (
        <Tag.StatusTag
          status={v === 'success' ? 'success' : 'warning'}
          variant="outline"
          size="s"
          closable={false}
        >
          {v === 'success' ? 'Успешно' : 'Частично'}
        </Tag.StatusTag>
      ),
    },
  ]

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      {!canEdit ? (
        <InlineMessage
          status="warning"
          type="colorful"
          closable={false}
          text="Режим «Просмотр»: загрузка новых файлов Excel отключена. Доступен только просмотр журнала загрузок."
        />
      ) : null}

      <div className="surface-panel field-stack" style={{ gap: 16 }}>
        <div className="toolbar-row">
          <div>
            <Typography styleType="title-3" weight="bold">
              Импорт замеров из Excel
            </Typography>
            <Typography styleType="caption-1">
              Поддержка цеховых таблиц .xlsx до 100 МБ: объединённые ячейки, спецстроки «Бандаж», «УГОЛ», «переезд»
            </Typography>
          </div>
          <Tag.StatusTag status="neutral" variant="outline" size="m" closable={false}>
            Формат .xlsx · до 100 МБ
          </Tag.StatusTag>
        </div>

        <Steps itemsCount={3} currentItem={step + 1} onStepClick={(n) => setStep(n - 1)} />
        <div className="flags-wrap">
          <Tag.StatusTag status={step >= 0 ? 'edited' : 'neutral'} variant="outline" size="s" closable={false}>
            1. Выбор файла .xlsx
          </Tag.StatusTag>
          <Tag.StatusTag status={step >= 1 ? 'edited' : 'neutral'} variant="outline" size="s" closable={false}>
            2. Разбор листов и объединённых ячеек
          </Tag.StatusTag>
          <Tag.StatusTag status={step >= 2 ? 'success' : 'neutral'} variant="outline" size="s" closable={false}>
            3. Пересчёт состояния и отчёт
          </Tag.StatusTag>
        </div>

        {canEdit ? (
          <div className="toolbar-row">
            <div className="toolbar-group">
              <Upload
                uploaderSize="m"
                styleType="primary"
                accept=".xlsx"
                onChange={() => setStep(1)}
              >
                Выбрать файл замеров .xlsx
              </Upload>
              <Button
                htmlType="button"
                styleType="secondary"
                size="m"
                beforeContent={<UploadIconM />}
                onClick={handleSimulateUpload}
              >
                Загрузить тестовый файл 2026
              </Button>
            </div>
            <div className="toolbar-group">
              <Checkbox checked={overwriteManual} onChange={(c) => setOverwriteManual(c)}>
                Перезаписывать ручные правки на ту же дату
              </Checkbox>
              <Checkbox checked={autoCreatePv} onChange={(c) => setAutoCreatePv(c)}>
                Автосоздавать новые пульповоды
              </Checkbox>
            </div>
          </div>
        ) : null}

        {step >= 1 ? (
          <div className="field-stack" style={{ gap: 10 }}>
            <InlineMessage
              status="info"
              type="colorful"
              closable={false}
              text={
                step === 1
                  ? 'Файл проверен: распознано 23 содержательных листа пульповодов, 2 служебных листа («накопит таблица», пустой «ПВ № 12») будут пропущены.'
                  : 'Загрузка завершена частично: обработано 9 868 строк по 23 листам, пропущено 3 строки без даты замера, пересчитано 12 480 труб.'
              }
            />
            {step === 2 ? (
              <>
                <InlineMessage
                  status="error"
                  type="colorful"
                  closable={false}
                  text="Отклонения факта от прогноза: труба 1,0,1 (Т.4: прогноз 6,7 мм → факт 4,8 мм, Δ −1,9 мм) и труба 1,1,1 (Т.3: прогноз 7,0 мм → факт 5,3 мм, Δ −1,7 мм)."
                />
                <InlineMessage
                  status="warning"
                  type="colorful"
                  closable={false}
                  text={
                    overwriteManual
                      ? 'Перезаписанные ручные правки: труба 1,0,2 (19.08.2025, Т.2: ручная правка 5,9 мм обновлена значением Excel 5,7 мм).'
                      : 'Защита ручных правок активна: ручная правка трубы 1,0,2 (Т.2 = 5,9 мм) сохранена без перезаписи.'
                  }
                />
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="surface-panel field-stack" style={{ gap: 12 }}>
        <Typography styleType="subtitle-1" weight="bold">
          Журнал загрузок
        </Typography>
        <div className="table-scroll-x">
          <Table<UploadLogRow>
            cols={logCols}
            data={logs}
            keyName="id"
            hiddenHeader
            hiddenFooter
            size="s"
            width="100%"
          />
        </div>
      </div>
    </div>
  )
}

/* =========================================================================
   2. СПРАВОЧНИК: ОБОРУДОВАНИЕ — 4 УРОВНЯ + DRAG-AND-DROP
   ========================================================================= */

interface EquipmentScreenProps {
  role: UserRole
  pipes: PipeRecord[]
  onOpenAddModal: (
    defaultLevel: 'pv' | 'line' | 'picket' | 'pipe',
    preset?: { pv?: string; line?: string; picket?: string },
  ) => void
  onEditPipe: (pipe: PipeRecord) => void
  onDeletePipe: (pipeId: string) => void
  onCascadeDeletePicket: (pv: string, line: string, picket: string) => void
  onTransferPipe: (pipeId: string, targetPv: string, targetLine: string, targetPicket: string) => void
  onMovePicket: (
    fromPv: string,
    fromLine: string,
    picketName: string,
    toPv: string,
    toLine: string,
  ) => void
  onMoveLine: (fromPv: string, lineName: string, toPv: string) => void
  onUndoLastMove?: () => void
  canUndoMove?: boolean
}

interface EquipmentNodeRow {
  id: string
  level: 'pv' | 'line' | 'picket' | 'pipe'
  name: string
  meta: string
  group: string
  status?: PipeRecord['status']
  childCount: number
  pipeRef?: PipeRecord
  pvName: string
  lineName: string
  picketName: string
}

interface DragPayload {
  level: 'line' | 'picket' | 'pipe'
  id: string
  label: string
  pvName: string
  lineName: string
  picketName: string
  pipeId?: string
}

export const EquipmentDirectoryScreen: React.FC<EquipmentScreenProps> = ({
  role,
  pipes,
  onOpenAddModal,
  onEditPipe,
  onDeletePipe,
  onCascadeDeletePicket,
  onTransferPipe,
  onMovePicket,
  onMoveLine,
  onUndoLastMove,
  canUndoMove,
}) => {
  const canEdit = role !== 'viewer'
  const [showSeed25, setShowSeed25] = useState(false)
  const [deleteGuardTarget, setDeleteGuardTarget] = useState<EquipmentNodeRow | null>(null)
  const [cascadeConfirm, setCascadeConfirm] = useState(false)
  const [transferTarget, setTransferTarget] = useState<PipeRecord | null>(null)
  const [transferDestKey, setTransferDestKey] = useState('')
  const [notice, setNotice] = useState('')

  // Drag-and-Drop state
  const [dragging, setDragging] = useState<DragPayload | null>(null)
  const [dropHoverId, setDropHoverId] = useState<string | null>(null)

  const picketTargets = useMemo(() => {
    const map = new Map<string, { pv: string; line: string; picket: string; label: string }>()
    for (const p of pipes) {
      const key = `${p.pv}|||${p.line}|||${p.picket}`
      if (!map.has(key)) {
        map.set(key, { pv: p.pv, line: p.line, picket: p.picket, label: `${p.pv} → ${p.line} → ${p.picket}` })
      }
    }
    return Array.from(map.entries()).map(([value, info]) => ({ value, label: info.label, info }))
  }, [pipes])

  const treeRows = useMemo<EquipmentNodeRow[]>(() => {
    const rows: EquipmentNodeRow[] = []
    const pvMap = new Map<string, PipeRecord[]>()
    for (const p of pipes) {
      const list = pvMap.get(p.pv) ?? []
      list.push(p)
      pvMap.set(p.pv, list)
    }
    for (const [pvName, pvPipes] of pvMap.entries()) {
      const lineMap = new Map<string, PipeRecord[]>()
      for (const p of pvPipes) {
        const list = lineMap.get(p.line) ?? []
        list.push(p)
        lineMap.set(p.line, list)
      }
      rows.push({
        id: `eq-pv-${pvName}`,
        level: 'pv',
        name: pvName,
        meta: `Линий: ${lineMap.size} · Труб: ${pvPipes.length}`,
        group: pvPipes[0]?.group ?? 'К-1',
        childCount: pvPipes.length,
        pvName,
        lineName: '',
        picketName: '',
      })
      for (const [lineName, linePipes] of lineMap.entries()) {
        const picketMap = new Map<string, PipeRecord[]>()
        for (const p of linePipes) {
          const list = picketMap.get(p.picket) ?? []
          list.push(p)
          picketMap.set(p.picket, list)
        }
        rows.push({
          id: `eq-line-${pvName}-${lineName}`,
          level: 'line',
          name: lineName,
          meta: `Пикетов: ${picketMap.size} · Труб: ${linePipes.length}`,
          group: '—',
          childCount: linePipes.length,
          pvName,
          lineName,
          picketName: '',
        })
        for (const [picketName, pkPipes] of picketMap.entries()) {
          rows.push({
            id: `eq-pk-${pvName}-${lineName}-${picketName}`,
            level: 'picket',
            name: picketName,
            meta: `Труб в пикете: ${pkPipes.length}`,
            group: '—',
            childCount: pkPipes.length,
            pvName,
            lineName,
            picketName,
          })
          for (const pipe of pkPipes) {
            const flags: string[] = []
            if (pipe.isCorner) flags.push('Угловая')
            if (pipe.isCrossing) flags.push('Переезд')
            if (pipe.isBandage) flags.push('Бандаж')
            if (!pipe.isMeasurable && !pipe.isBandage) flags.push('Неизмеряемая')
            rows.push({
              id: `eq-pipe-${pipe.id}`,
              level: 'pipe',
              name: `Труба ${pipe.label}`,
              meta: `L=${pipe.lengthM} м${flags.length ? ` · ${flags.join(', ')}` : ''} · Ремонты: ${pipe.repairs.join(', ') || 'нет'}`,
              group: pipe.group,
              status: pipe.status,
              childCount: 0,
              pipeRef: pipe,
              pvName,
              lineName,
              picketName,
            })
          }
        }
      }
    }
    return rows
  }, [pipes])

  const canDropOnto = (drag: DragPayload | null, target: EquipmentNodeRow): boolean => {
    if (!drag || !canEdit) return false
    if (drag.id === target.id) return false
    // Pipe can drop onto any Picket (different from current)
    if (drag.level === 'pipe' && target.level === 'picket') {
      return !(
        drag.pvName === target.pvName &&
        drag.lineName === target.lineName &&
        drag.picketName === target.picketName
      )
    }
    // Picket can drop onto any Line (different from current)
    if (drag.level === 'picket' && target.level === 'line') {
      return !(drag.pvName === target.pvName && drag.lineName === target.lineName)
    }
    // Line can drop onto any Pipeline (different from current)
    if (drag.level === 'line' && target.level === 'pv') {
      return drag.pvName !== target.pvName
    }
    return false
  }

  const handleDragStart = (e: React.DragEvent, row: EquipmentNodeRow) => {
    if (!canEdit || row.level === 'pv') {
      e.preventDefault()
      return
    }
    const payload: DragPayload = {
      level: row.level,
      id: row.id,
      label: row.name,
      pvName: row.pvName,
      lineName: row.lineName,
      picketName: row.picketName,
      pipeId: row.pipeRef?.id,
    }
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', JSON.stringify(payload))
    setDragging(payload)
  }

  const handleDrop = (e: React.DragEvent, target: EquipmentNodeRow) => {
    e.preventDefault()
    setDropHoverId(null)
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

    if (payload.level === 'pipe' && payload.pipeId && target.level === 'picket') {
      onTransferPipe(payload.pipeId, target.pvName, target.lineName, target.picketName)
      setNotice(
        `${payload.label} перенесена в «${target.pvName} → ${target.lineName} → ${target.picketName}» с сохранением истории замеров и ремонтов.`,
      )
    } else if (payload.level === 'picket' && target.level === 'line') {
      onMovePicket(payload.pvName, payload.lineName, payload.picketName, target.pvName, target.lineName)
      setNotice(
        `Пикет «${payload.picketName}» со всеми трубами перенесён в «${target.pvName} → ${target.lineName}».`,
      )
    } else if (payload.level === 'line' && target.level === 'pv') {
      onMoveLine(payload.pvName, payload.lineName, target.pvName)
      setNotice(`Линия «${payload.lineName}» со всеми пикетами и трубами перенесена в «${target.pvName}».`)
    }
  }

  const levelBadge = (level: EquipmentNodeRow['level']) => {
    if (level === 'pv') return { text: 'ПВ', status: 'edited' as const }
    if (level === 'line') return { text: 'Линия', status: 'neutral' as const }
    if (level === 'picket') return { text: 'Пикет', status: 'warning' as const }
    return { text: 'Труба', status: 'success' as const }
  }

  const seedCols: TableColProps<(typeof REGULATION_PIPELINES)[number]>[] = [
    { name: 'name', title: 'Пульповод (Приложение 1 Регламента)', width: 220 },
    {
      name: 'diameterMm',
      title: 'Диаметр',
      width: 110,
      render: (v) => `Ду ${String(v)} мм`,
    },
    { name: 'section', title: 'Участок трассы' },
    {
      name: 'defaultGroup',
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
      {notice ? (
        <InlineMessage
          status="success"
          type="colorful"
          closable={false}
          text={notice}
          afterContent={
            canUndoMove && onUndoLastMove ? (
              <Button
                htmlType="button"
                styleType="secondary"
                size="xs"
                onClick={() => {
                  onUndoLastMove()
                  setNotice('Последний перенос отменён.')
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
                : 'Просмотр иерархии оборудования (для переноса и редактирования переключите роль)'}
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
                  onClick={() => onOpenAddModal('pv')}
                >
                  + Узел иерархии
                </Button>
                <Button
                  htmlType="button"
                  styleType="primary"
                  size="m"
                  beforeContent={<PlusIconM />}
                  onClick={() => onOpenAddModal('pipe')}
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
              <span>Параметры / Ремонты</span>
              <span>Группа</span>
              <span>Статус</span>
              <span>Действия</span>
            </div>

            {treeRows.map((row) => {
              const indent =
                row.level === 'pv' ? 0 : row.level === 'line' ? 16 : row.level === 'picket' ? 32 : 48
              const b = levelBadge(row.level)
              const isDraggable = canEdit && row.level !== 'pv'
              const isDraggingThis = dragging?.id === row.id
              const isValidTarget = canDropOnto(dragging, row)
              const isDropHover = dropHoverId === row.id && isValidTarget

              return (
                <div
                  key={row.id}
                  role="row"
                  data-node-id={row.id}
                  data-node-level={row.level}
                  draggable={isDraggable}
                  onDragStart={(e) => handleDragStart(e, row)}
                  onDragEnd={() => {
                    setDragging(null)
                    setDropHoverId(null)
                  }}
                  onDragOver={(e) => {
                    if (canDropOnto(dragging, row)) {
                      e.preventDefault()
                      e.dataTransfer.dropEffect = 'move'
                      if (dropHoverId !== row.id) setDropHoverId(row.id)
                    }
                  }}
                  onDragLeave={() => {
                    if (dropHoverId === row.id) setDropHoverId(null)
                  }}
                  onDrop={(e) => handleDrop(e, row)}
                  className={[
                    'eq-tree-row',
                    isDraggable ? 'eq-tree-row--draggable' : '',
                    isDraggingThis ? 'eq-tree-row--dragging' : '',
                    isDropHover ? 'eq-tree-row--drop-target' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <div style={{ paddingLeft: indent, display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    {isDraggable ? (
                      <span
                        className="eq-drag-handle"
                        title="Потяните мышкой для переноса в другой узел"
                        aria-hidden="true"
                      >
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
                          onClick={() => onEditPipe(row.pipeRef!)}
                        >
                          Правка
                        </Button>
                        <Button
                          htmlType="button"
                          styleType="link"
                          size="xs"
                          beforeContent={<ArrowLeftRightIconM />}
                          onClick={() => {
                            const p = row.pipeRef!
                            setTransferTarget(p)
                            setTransferDestKey(`${p.pv}|||${p.line}|||${p.picket}`)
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
                          onClick={() => {
                            onDeletePipe(row.pipeRef!.id)
                            setNotice(`Труба ${row.pipeRef!.label} удалена из иерархии.`)
                          }}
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
                            onOpenAddModal('pipe', {
                              pv: row.pvName,
                              line: row.lineName,
                              picket: row.picketName,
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
                          onClick={() => {
                            setCascadeConfirm(false)
                            setDeleteGuardTarget(row)
                          }}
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
                          onOpenAddModal(row.level === 'pv' ? 'line' : 'picket', {
                            pv: row.pvName,
                            line: row.lineName || 'Линия 1',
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

      {showSeed25 ? (
        <div className="surface-panel field-stack" style={{ gap: 12 }}>
          <div className="toolbar-row">
            <div>
              <Typography styleType="subtitle-1" weight="bold">
                Стартовый перечень 25 пульповодов (Приложение 1 Регламента УПКиО)
              </Typography>
              <Typography styleType="caption-1">
                Диаметры Ду 1220, Ду 325 и Ду 273 мм
              </Typography>
            </div>
            <Tag.StatusTag status="edited" variant="outline" size="m" closable={false}>
              25 ниток ПВ
            </Tag.StatusTag>
          </div>
          <div className="table-scroll-x">
            <Table<(typeof REGULATION_PIPELINES)[number]>
              cols={seedCols}
              data={REGULATION_PIPELINES}
              keyName="id"
              hiddenHeader
              hiddenFooter
              size="s"
              width="100%"
            />
          </div>
        </div>
      ) : null}

      {/* Защита от удаления непустого узла */}
      <Modal
        open={Boolean(deleteGuardTarget)}
        onClose={() => setDeleteGuardTarget(null)}
        title={`Удаление узла «${deleteGuardTarget?.name ?? ''}»`}
        width={560}
        footer={
          <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
            <Button htmlType="button" styleType="secondary" size="m" onClick={() => setDeleteGuardTarget(null)}>
              Отмена
            </Button>
            <Button
              htmlType="button"
              styleType="primary"
              size="m"
              disabled={!cascadeConfirm}
              onClick={() => {
                if (deleteGuardTarget) {
                  onCascadeDeletePicket(
                    deleteGuardTarget.pvName,
                    deleteGuardTarget.lineName,
                    deleteGuardTarget.picketName,
                  )
                  setNotice(
                    `Выполнено каскадное удаление узла «${deleteGuardTarget.name}» (${deleteGuardTarget.childCount} труб).`,
                  )
                }
                setDeleteGuardTarget(null)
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
            text={`Обычное удаление запрещено: внутри «${deleteGuardTarget?.name ?? ''}» находятся вложенные трубы (${deleteGuardTarget?.childCount ?? 0} шт.) с историей замеров и ремонтов.`}
          />
          <Typography styleType="body-2">
            Сначала перетащите трубы в другой пикет (вся история замеров и ремонтов сохранится), либо явно подтвердите каскадное удаление.
          </Typography>
          <Checkbox checked={cascadeConfirm} onChange={(c) => setCascadeConfirm(c)}>
            Подтверждаю каскадное удаление узла и всех вложенных труб
          </Checkbox>
        </div>
      </Modal>

      {/* Перенос трубы через диалог */}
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
              onClick={() => {
                const chosen = picketTargets.find((t) => t.value === transferDestKey)
                if (transferTarget && chosen) {
                  onTransferPipe(transferTarget.id, chosen.info.pv, chosen.info.line, chosen.info.picket)
                  setNotice(
                    `Труба ${transferTarget.label} перенесена в «${chosen.label}» с сохранением всей истории замеров и ремонтов.`,
                  )
                }
                setTransferTarget(null)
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
            text="При переносе трубы все исторические замеры, ручные правки и записи ремонтов полностью сохраняются. Трубу также можно просто перетащить мышкой в таблице."
          />
          <div className="modal-field">
            <span className="modal-field__label">Целевой пикет</span>
            <Selector
              size="m"
              width="100%"
              value={transferDestKey}
              items={picketTargets.map((t) => ({ label: t.label, value: t.value }))}
              onChange={(v) => setTransferDestKey(String(v))}
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}

/* =========================================================================
   3. СПРАВОЧНИК: ИЗНОС И ПРОФИЛИ
   ========================================================================= */

interface CascadeRow {
  id: string
  level: string
  target: string
  ownRate: number | null
  effectiveRate: number
  source: string
}

export const WearDirectoryScreen: React.FC<{ role: UserRole }> = ({ role }) => {
  const canEdit = role !== 'viewer'
  const [globalRate, setGlobalRate] = useState(4.5)
  const [pk1Override, setPk1Override] = useState<number | null>(6.0)
  const [angularShiftHalf, setAngularShiftHalf] = useState(true)
  const [sectorTopBottom, setSectorTopBottom] = useState(0)
  const [sectorSides, setSectorSides] = useState(1.5)
  const [cornerFactor, setCornerFactor] = useState(1.4)
  const [crossingFactor, setCrossingFactor] = useState(1.0)
  const [histEnabled, setHistEnabled] = useState(true)
  const [histYears, setHistYears] = useState(3)
  const [anomalyLimit, setAnomalyLimit] = useState(15)
  const [devMm, setDevMm] = useState(1.5)
  const [devPct, setDevPct] = useState(30)
  const [savedBanner, setSavedBanner] = useState('')

  const cascadeRows: CascadeRow[] = [
    { id: 'c1', level: '1. Глобально', target: 'Все пульповоды', ownRate: globalRate, effectiveRate: globalRate, source: 'Собственное' },
    { id: 'c2', level: '2. Пульповод', target: 'ПВ 1 (Ду 1220)', ownRate: null, effectiveRate: globalRate, source: 'Унаследовано: Глобально' },
    { id: 'c3', level: '3. Линия', target: 'ПВ 1 → Линия 1', ownRate: null, effectiveRate: globalRate, source: 'Унаследовано: Глобально' },
    {
      id: 'c4',
      level: '4. Пикет',
      target: 'ПВ 1 → Линия 1 → ПК 1',
      ownRate: pk1Override,
      effectiveRate: pk1Override ?? globalRate,
      source: pk1Override !== null ? 'Собственное переопределение' : 'Унаследовано: Глобально',
    },
    {
      id: 'c5',
      level: '5. Труба',
      target: 'Труба 1,1,1 (в ПК 1)',
      ownRate: null,
      effectiveRate: pk1Override ?? globalRate,
      source: pk1Override !== null ? 'Унаследовано: Пикет ПК 1' : 'Унаследовано: Глобально',
    },
  ]

  const cascadeCols: TableColProps<CascadeRow>[] = [
    { name: 'level', title: 'Уровень каскада', width: 140 },
    { name: 'target', title: 'Объект', width: 220 },
    {
      name: 'ownRate',
      title: 'Собственное, мм/год',
      width: 160,
      render: (v) => (v !== null ? `${Number(v).toFixed(2)} мм/год` : '— (наследуется)'),
    },
    {
      name: 'effectiveRate',
      title: 'Эффективная скорость',
      width: 215,
      render: (v) => (
        <Typography styleType="body-2" weight="semibold">
          {Number(v).toFixed(2)} мм/год ({(Number(v) / 12).toFixed(3)} мм/мес)
        </Typography>
      ),
    },
    {
      name: 'source',
      title: 'Источник',
      width: 210,
      render: (v) => (
        <Tag.StatusTag
          status={String(v).startsWith('Собств') ? 'edited' : 'neutral'}
          variant="outline"
          size="s"
          closable={false}
        >
          {String(v)}
        </Tag.StatusTag>
      ),
    },
  ]

  const effectiveSideRate = +(globalRate * cornerFactor * sectorSides).toFixed(2)
  const effectiveTopRate = +(globalRate * cornerFactor * sectorTopBottom).toFixed(2)

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      {savedBanner ? (
        <InlineMessage status="success" type="colorful" closable={false} text={savedBanner} />
      ) : null}

      <div className="surface-panel field-stack" style={{ gap: 12 }}>
        <div className="toolbar-row">
          <div>
            <Typography styleType="title-3" weight="bold">
              Каскад базовой скорости износа
            </Typography>
            <Typography styleType="caption-1">
              Глобально → Пульповод → Линия → Пикет → Труба (авторасчёт мм/мес)
            </Typography>
          </div>
          {canEdit ? (
            <div className="toolbar-group">
              <div style={{ width: 155 }}>
                <Typography styleType="caption-2">Глобально (мм/год)</Typography>
                <InputNumber
                  size="m"
                  wrapperStyle={{ width: '100%' }}
                  value={globalRate}
                  min={0.1}
                  max={25}
                  step={0.5}
                  precision={1}
                  onChange={(v) => setGlobalRate(typeof v === 'number' ? v : 4.5)}
                />
              </div>
              <div style={{ width: 165 }}>
                <Typography styleType="caption-2">Переопр. ПК 1 (мм/год)</Typography>
                <InputNumber
                  size="m"
                  wrapperStyle={{ width: '100%' }}
                  value={pk1Override}
                  min={0}
                  max={25}
                  step={0.5}
                  precision={1}
                  onChange={(v) => setPk1Override(typeof v === 'number' ? v : null)}
                />
              </div>
            </div>
          ) : null}
        </div>
        <div className="table-scroll-x">
          <Table<CascadeRow>
            cols={cascadeCols}
            data={cascadeRows}
            keyName="id"
            hiddenHeader
            hiddenFooter
            size="s"
            width="100%"
          />
        </div>
      </div>

      <div className="two-col-grid">
        <div className="surface-panel field-stack" style={{ gap: 12 }}>
          <Typography styleType="subtitle-1" weight="bold">
            Секторный профиль и сетка точек
          </Typography>
          <div className="toolbar-row">
            <Typography styleType="body-2">Смещение сетки точек на полшага (от «12 часов»)</Typography>
            <Switch
              checked={angularShiftHalf}
              disabled={!canEdit}
              onChange={(e) => setAngularShiftHalf(e.target.checked)}
            />
          </div>

          <div className="sector-preview-box">
            <svg width="112" height="112" viewBox="0 0 120 120" aria-label="Секторный профиль износа">
              <circle cx="60" cy="60" r="46" fill="none" stroke="#94a3b8" strokeWidth="10" strokeOpacity="0.25" />
              <path d="M 38 20 A 46 46 0 0 1 82 20" fill="none" stroke={sectorTopBottom === 0 ? '#16a34a' : '#f59e0b'} strokeWidth="10" strokeLinecap="round" />
              <path d="M 82 100 A 46 46 0 0 1 38 100" fill="none" stroke={sectorTopBottom === 0 ? '#16a34a' : '#f59e0b'} strokeWidth="10" strokeLinecap="round" />
              <path d="M 96 32 A 46 46 0 0 1 96 88" fill="none" stroke={sectorSides >= 1.3 ? '#dc2626' : '#0284c7'} strokeWidth="10" strokeLinecap="round" />
              <path d="M 24 88 A 46 46 0 0 1 24 32" fill="none" stroke={sectorSides >= 1.3 ? '#dc2626' : '#0284c7'} strokeWidth="10" strokeLinecap="round" />
              {Array.from({ length: 8 }, (_, idx) => {
                const deg = idx * 45 + (angularShiftHalf ? 22.5 : 0)
                const rad = ((deg - 90) * Math.PI) / 180
                const px = 60 + 46 * Math.cos(rad)
                const py = 60 + 46 * Math.sin(rad)
                return <circle key={idx} cx={px} cy={py} r="4" fill="#ffffff" stroke="#002f6c" strokeWidth="2" />
              })}
              <text x="60" y="57" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">
                {angularShiftHalf ? '+22,5°' : '0°'}
              </text>
              <text x="60" y="70" textAnchor="middle" fontSize="9" fill="#64748b">
                N = 8
              </text>
            </svg>
            <div className="field-stack" style={{ gap: 4 }}>
              <Typography styleType="body-2" weight="semibold">
                Пример для угловой трубы:
              </Typography>
              <Typography styleType="caption-1">
                Боковые секторы (3ч / 9ч): <b>{effectiveSideRate} мм/год</b>
              </Typography>
              <Typography styleType="caption-1">
                Верх / Низ (12ч / 6ч): <b>{effectiveTopRate} мм/год</b>
              </Typography>
              <Typography styleType="caption-2">
                База ({globalRate}) × Угловая ({cornerFactor}) × Сектор
              </Typography>
            </div>
          </div>

          <div className="modal-grid-2">
            <div className="modal-field">
              <span className="modal-field__label">Коэф. Верх / Низ</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={sectorTopBottom}
                min={0}
                max={3}
                step={0.1}
                precision={1}
                disabled={!canEdit}
                onChange={(v) => setSectorTopBottom(typeof v === 'number' ? v : 0)}
              />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Коэф. Боковые (3ч / 9ч)</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={sectorSides}
                min={0}
                max={3}
                step={0.1}
                precision={1}
                disabled={!canEdit}
                onChange={(v) => setSectorSides(typeof v === 'number' ? v : 1.5)}
              />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Коэф. «Угловая»</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={cornerFactor}
                min={0}
                max={5}
                step={0.1}
                precision={1}
                disabled={!canEdit}
                onChange={(v) => setCornerFactor(typeof v === 'number' ? v : 1.4)}
              />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Коэф. «Переезд»</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={crossingFactor}
                min={0}
                max={5}
                step={0.1}
                precision={1}
                disabled={!canEdit}
                onChange={(v) => setCrossingFactor(typeof v === 'number' ? v : 1.0)}
              />
            </div>
          </div>
        </div>

        <div className="surface-panel field-stack" style={{ gap: 12 }}>
          <Typography styleType="subtitle-1" weight="bold">
            Прогноз по истории замеров и контроль отклонений
          </Typography>
          <div className="toolbar-row">
            <Typography styleType="body-2">Прогноз по истории замеров (с приведением разворота 180°)</Typography>
            <Switch
              checked={histEnabled}
              disabled={!canEdit}
              onChange={(e) => setHistEnabled(e.target.checked)}
            />
          </div>
          <div className="modal-grid-2">
            <div className="modal-field">
              <span className="modal-field__label">Последовательных лет истории</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={histYears}
                min={2}
                max={10}
                step={1}
                disabled={!canEdit || !histEnabled}
                onChange={(v) => setHistYears(typeof v === 'number' ? v : 3)}
              />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Порог аномалии скорости, мм/год</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={anomalyLimit}
                min={5}
                max={50}
                step={1}
                disabled={!canEdit}
                onChange={(v) => setAnomalyLimit(typeof v === 'number' ? v : 15)}
              />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Порог отклонения прогноза, мм</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={devMm}
                min={0.5}
                max={10}
                step={0.1}
                precision={1}
                disabled={!canEdit}
                onChange={(v) => setDevMm(typeof v === 'number' ? v : 1.5)}
              />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Порог отклонения прогноза, %</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={devPct}
                min={5}
                max={100}
                step={5}
                disabled={!canEdit}
                onChange={(v) => setDevPct(typeof v === 'number' ? v : 30)}
              />
            </div>
          </div>

          <InlineMessage
            status="info"
            type="default"
            closable={false}
            text="При наличии 3 и более последовательных лет замеров коэффициенты угловости и секторов повторно не применяются — они уже отражены в фактических замерах."
          />

          {canEdit ? (
            <div style={{ marginTop: 'auto', paddingTop: 4 }}>
              <Button
                htmlType="button"
                styleType="primary"
                size="m"
                beforeContent={<CheckIconM />}
                onClick={() =>
                  setSavedBanner(
                    `Параметры износа сохранены (глобальная ${globalRate} мм/год, боковой сектор ×${sectorSides}, угловая ×${cornerFactor}). Пересчёт выполнен.`,
                  )
                }
              >
                Сохранить и пересчитать пульповоды
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/* =========================================================================
   4. СПРАВОЧНИК: ТОЛЩИНЫ И УРОВНИ
   ========================================================================= */

interface ThresholdConfig {
  id: string
  group: 'К-1' | 'К-2' | 'К-3'
  diameterNote: string
  replaceMm: number
  turnMm: number
  horizonMonths: number
  periodMonths: number
}

interface CriticalityLevelRow {
  id: string
  order: number
  name: string
  tagStatus: 'error' | 'warning' | 'success'
  action: string
  marginBound: string
}

const CRITICALITY_LEVELS: CriticalityLevelRow[] = [
  { id: 'cl-1', order: 1, name: 'Требуется замена трубы', tagStatus: 'error', action: 'Заменить трубу', marginBound: '≤ 0,0 мм до порога замены' },
  { id: 'cl-2', order: 2, name: 'Требуется разворот трубы', tagStatus: 'warning', action: 'Перевернуть трубу', marginBound: '≤ 0,0 мм до порога разворота' },
  { id: 'cl-3', order: 3, name: 'Продолжить эксплуатацию', tagStatus: 'success', action: 'Мониторинг по плану', marginBound: '> 0,0 мм (с флагом ≤ N мес.)' },
]

export const ThresholdsDirectoryScreen: React.FC<{ role: UserRole }> = ({ role }) => {
  const canEdit = role !== 'viewer'
  const [rows, setRows] = useState<ThresholdConfig[]>([
    { id: 'k1', group: 'К-1', diameterNote: 'Высокое давление / от ПНС (Ду 1220: 6/6 мм)', replaceMm: 5.0, turnMm: 6.0, horizonMonths: 6, periodMonths: 60 },
    { id: 'k2', group: 'К-2', diameterNote: 'Среднее давление / магистраль (Ду 1220: 5/6 мм)', replaceMm: 4.0, turnMm: 5.0, horizonMonths: 6, periodMonths: 72 },
    { id: 'k3', group: 'К-3', diameterNote: 'Низкое давление / карты намыва (Ду 1220: 4 мм)', replaceMm: 4.0, turnMm: 4.5, horizonMonths: 6, periodMonths: 84 },
  ])
  const [savedMsg, setSavedMsg] = useState('')

  const invalidRows = rows.filter((r) => r.turnMm < r.replaceMm)

  const updateRow = (id: string, patch: Partial<ThresholdConfig>) => {
    setSavedMsg('')
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  const thresholdCols: TableColProps<ThresholdConfig>[] = [
    {
      name: 'group',
      title: 'Группа',
      width: 75,
      render: (v) => (
        <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
          {String(v)}
        </Tag.StatusTag>
      ),
    },
    { name: 'diameterNote', title: 'Применение по Регламенту', width: 280 },
    {
      name: 'replaceMm',
      title: 'Замена, мм',
      width: 130,
      render: (_, r) => (
        <InputNumber
          size="m"
          wrapperStyle={{ width: '100%' }}
          value={r.replaceMm}
          min={1}
          max={20}
          step={0.5}
          precision={1}
          disabled={!canEdit}
          onChange={(v) => updateRow(r.id, { replaceMm: typeof v === 'number' ? v : r.replaceMm })}
        />
      ),
    },
    {
      name: 'turnMm',
      title: 'Разворот, мм',
      width: 135,
      render: (_, r) => (
        <InputNumber
          size="m"
          wrapperStyle={{ width: '100%' }}
          value={r.turnMm}
          min={1}
          max={20}
          step={0.5}
          precision={1}
          disabled={!canEdit}
          onChange={(v) => updateRow(r.id, { turnMm: typeof v === 'number' ? v : r.turnMm })}
        />
      ),
    },
    {
      name: 'horizonMonths',
      title: 'Горизонт N',
      width: 120,
      render: (_, r) => (
        <InputNumber
          size="m"
          wrapperStyle={{ width: '100%' }}
          value={r.horizonMonths}
          min={1}
          max={36}
          step={1}
          disabled={!canEdit}
          onChange={(v) => updateRow(r.id, { horizonMonths: typeof v === 'number' ? v : r.horizonMonths })}
        />
      ),
    },
    {
      name: 'periodMonths',
      title: 'Неизмер., мес.',
      width: 130,
      render: (_, r) => (
        <InputNumber
          size="m"
          wrapperStyle={{ width: '100%' }}
          value={r.periodMonths}
          min={12}
          max={180}
          step={6}
          disabled={!canEdit}
          onChange={(v) => updateRow(r.id, { periodMonths: typeof v === 'number' ? v : r.periodMonths })}
        />
      ),
    },
  ]

  const levelCols: TableColProps<CriticalityLevelRow>[] = [
    { name: 'order', title: 'Порядок', width: 90 },
    {
      name: 'name',
      title: 'Уровень критичности',
      width: 260,
      render: (_, r) => (
        <Tag.StatusTag status={r.tagStatus} variant="outline" size="m" closable={false}>
          {r.name}
        </Tag.StatusTag>
      ),
    },
    { name: 'action', title: 'Действие ТОиР', width: 220 },
    { name: 'marginBound', title: 'Правило границы запаса', width: 260 },
  ]

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      <div className="surface-panel field-stack" style={{ gap: 12 }}>
        <div className="toolbar-row">
          <div>
            <Typography styleType="title-3" weight="bold">
              Критические толщины замены и разворота
            </Typography>
            <Typography styleType="caption-1">
              Толщина разворота должна быть не меньше толщины замены
            </Typography>
          </div>
          {canEdit ? (
            <Button
              htmlType="button"
              styleType="primary"
              size="m"
              disabled={invalidRows.length > 0}
              beforeContent={<CheckIconM />}
              onClick={() =>
                setSavedMsg('Пороги критических толщин (К-1 / К-2 / К-3) сохранены. Запущен пересчёт рекомендаций ТОиР.')
              }
            >
              Сохранить пороги
            </Button>
          ) : null}
        </div>

        {invalidRows.length > 0 ? (
          <InlineMessage
            status="error"
            type="colorful"
            closable={false}
            text={`Ошибка проверки (${invalidRows.map((r) => r.group).join(', ')}): толщина разворота не может быть меньше толщины замены.`}
          />
        ) : null}

        {savedMsg ? (
          <InlineMessage status="success" type="colorful" closable={false} text={savedMsg} />
        ) : null}

        <div className="table-scroll-x">
          <Table<ThresholdConfig>
            cols={thresholdCols}
            data={rows}
            keyName="id"
            hiddenHeader
            hiddenFooter
            size="s"
            width="100%"
          />
        </div>

        <InlineMessage
          status="info"
          type="default"
          closable={false}
          text="Справка из Приложения 2 Регламента УПКиО: для Ду 1220 К-1 — 6/6 мм, К-2 — 5/6 мм, К-3 — 4 мм; для Ду 325/273 К-1 — 4/4 мм, К-2 — 4/4–5 мм."
        />
      </div>

      <div className="surface-panel field-stack" style={{ gap: 12 }}>
        <Typography styleType="subtitle-1" weight="bold">
          Уровни критичности и цветовая схема
        </Typography>
        <div className="table-scroll-x">
          <Table<CriticalityLevelRow>
            cols={levelCols}
            data={CRITICALITY_LEVELS}
            keyName="id"
            hiddenHeader
            hiddenFooter
            size="s"
            width="100%"
          />
        </div>
      </div>
    </div>
  )
}

/* =========================================================================
   5. РОЛИ И ДОСТУП
   ========================================================================= */

interface AdGroupRow {
  id: string
  adGroup: string
  role: string
  members: number
}

interface LocalUserRow {
  id: string
  login: string
  title: string
  role: string
  active: boolean
}

export const RolesAccessScreen: React.FC<{
  role: UserRole
  onChangePreviewRole: (next: UserRole) => void
}> = ({ role, onChangePreviewRole }) => {
  const isAdmin = role === 'admin'
  const [adOnline, setAdOnline] = useState(true)
  const [localUsers, setLocalUsers] = useState<LocalUserRow[]>([
    { id: 'lu-1', login: 'local_admin', title: 'Резервный администратор (при недоступности AD)', role: 'Администратор', active: true },
    { id: 'lu-2', login: 'contractor_uzt', title: 'Подрядчик УЗТ (роль не выше Редактора)', role: 'Редактор', active: true },
  ])
  const [newLogin, setNewLogin] = useState('')

  const adGroups: AdGroupRow[] = [
    { id: 'g1', adGroup: 'CN=UG-UHH-PV-Admins,OU=Groups', role: 'Администратор', members: 3 },
    { id: 'g2', adGroup: 'CN=UG-UHH-PV-Editors,OU=Groups', role: 'Редактор', members: 14 },
    { id: 'g3', adGroup: 'CN=UG-UHH-PV-Viewers,OU=Groups', role: 'Просмотр', members: 48 },
  ]

  const adCols: TableColProps<AdGroupRow>[] = [
    { name: 'adGroup', title: 'Корпоративная группа AD / LDAP', width: 380 },
    {
      name: 'role',
      title: 'Роль в системе',
      width: 180,
      render: (v) => (
        <Tag.StatusTag status={v === 'Администратор' ? 'edited' : 'neutral'} variant="outline" size="s" closable={false}>
          {String(v)}
        </Tag.StatusTag>
      ),
    },
    { name: 'members', title: 'Сотрудников', width: 130 },
  ]

  const localCols: TableColProps<LocalUserRow>[] = [
    { name: 'login', title: 'Логин', width: 170 },
    { name: 'title', title: 'Назначение', width: 360 },
    {
      name: 'role',
      title: 'Роль',
      width: 160,
      render: (v) => (
        <Tag.StatusTag status="neutral" variant="outline" size="s" closable={false}>
          {String(v)}
        </Tag.StatusTag>
      ),
    },
    {
      name: 'active',
      title: 'Состояние',
      width: 130,
      render: (v) => (
        <Tag.StatusTag status={v ? 'success' : 'error'} variant="outline" size="s" closable={false}>
          {v ? 'Активна' : 'Отключена'}
        </Tag.StatusTag>
      ),
    },
  ]

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      <div className="surface-panel field-stack" style={{ gap: 12 }}>
        <div className="toolbar-row">
          <div>
            <Typography styleType="title-3" weight="bold">
              Управление доступом и интеграция AD / LDAP
            </Typography>
            <Typography styleType="caption-1">
              Настройка ролей корпоративных групп и локальных учётных записей
            </Typography>
          </div>
          <div className="toolbar-group">
            <Typography styleType="caption-1">AD / LDAP в сети:</Typography>
            <Switch checked={adOnline} onChange={(e) => setAdOnline(e.target.checked)} />
            <Tag.StatusTag status={adOnline ? 'success' : 'error'} variant="outline" size="m" closable={false}>
              {adOnline ? 'AD доступен' : 'AD недоступен'}
            </Tag.StatusTag>
          </div>
        </div>

        {!adOnline ? (
          <InlineMessage
            status="warning"
            type="colorful"
            closable={false}
            text="Корпоративный каталог недоступен: активные сессии сохраняются, новые входы через AD временно заблокированы, резервный администратор local_admin доступен."
          />
        ) : null}

        <div className="toolbar-group">
          <Typography styleType="caption-1" weight="semibold">
            Текущая роль в интерфейсе:
          </Typography>
          <Button
            htmlType="button"
            styleType={role === 'admin' ? 'primary' : 'secondary'}
            size="s"
            onClick={() => onChangePreviewRole('admin')}
          >
            Администратор
          </Button>
          <Button
            htmlType="button"
            styleType={role === 'editor' ? 'primary' : 'secondary'}
            size="s"
            onClick={() => onChangePreviewRole('editor')}
          >
            Редактор
          </Button>
          <Button
            htmlType="button"
            styleType={role === 'viewer' ? 'primary' : 'secondary'}
            size="s"
            onClick={() => onChangePreviewRole('viewer')}
          >
            Просмотр (только чтение)
          </Button>
        </div>
      </div>

      <div className="field-stack" style={{ gap: 16 }}>
        <div className="surface-panel field-stack" style={{ gap: 12 }}>
          <Typography styleType="subtitle-1" weight="bold">
            Сопоставление групп AD / LDAP
          </Typography>
          <div className="table-scroll-x">
            <Table<AdGroupRow>
              cols={adCols}
              data={adGroups}
              keyName="id"
              hiddenHeader
              hiddenFooter
              size="s"
              width="100%"
            />
          </div>
        </div>

        <div className="surface-panel field-stack" style={{ gap: 12 }}>
          <Typography styleType="subtitle-1" weight="bold">
            Локальные учётные записи
          </Typography>
          <div className="table-scroll-x">
            <Table<LocalUserRow>
              cols={localCols}
              data={localUsers}
              keyName="id"
              hiddenHeader
              hiddenFooter
              size="s"
              width="100%"
            />
          </div>
          {isAdmin ? (
            <>
              <Divider />
              <div className="toolbar-group">
                <div style={{ flex: 1, minWidth: 220 }}>
                  <Input
                    size="m"
                    wrapperStyle={{ width: '100%' }}
                    value={newLogin}
                    placeholder="Логин нового подрядчика (роль не выше Редактора)"
                    onChange={(e) => setNewLogin(e.target.value)}
                  />
                </div>
                <Button
                  htmlType="button"
                  styleType="secondary"
                  size="m"
                  beforeContent={<PlusIconM />}
                  disabled={!newLogin.trim()}
                  onClick={() => {
                    setLocalUsers((prev) => [
                      ...prev,
                      {
                        id: `lu-${Date.now()}`,
                        login: newLogin.trim(),
                        title: 'Подрядная организация (УЗТ)',
                        role: 'Редактор',
                        active: true,
                      },
                    ])
                    setNewLogin('')
                  }}
                >
                  Создать запись
                </Button>
              </div>
            </>
          ) : (
            <InlineMessage
              status="info"
              type="default"
              closable={false}
              text="Создание и отключение учётных записей доступно только роли «Администратор»."
            />
          )}
        </div>
      </div>
    </div>
  )
}

/* =========================================================================
   6. МОДАЛЬНОЕ ОКНО: ДОБАВИТЬ / РЕДАКТИРОВАТЬ ОБЪЕКТ ИЕРАРХИИ
   ========================================================================= */

interface HierarchyModalProps {
  open: boolean
  mode: 'add' | 'edit'
  defaultLevel: 'pv' | 'line' | 'picket' | 'pipe'
  preset?: { pv?: string; line?: string; picket?: string }
  editingPipe?: PipeRecord | null
  existingPipes: PipeRecord[]
  onClose: () => void
  onAddPipe: (pipe: PipeRecord) => void
  onUpdatePipe: (pipe: PipeRecord) => void
}

export const HierarchyObjectModal: React.FC<HierarchyModalProps> = ({
  open,
  mode,
  defaultLevel,
  preset,
  editingPipe,
  existingPipes,
  onClose,
  onAddPipe,
  onUpdatePipe,
}) => {
  const [level, setLevel] = useState<'pv' | 'line' | 'picket' | 'pipe'>(defaultLevel)
  const [pv, setPv] = useState(preset?.pv ?? 'ПВ 1')
  const [line, setLine] = useState(preset?.line ?? 'Линия 1')
  const [picket, setPicket] = useState(preset?.picket ?? 'ПК 2')
  const [label, setLabel] = useState('1,2,2')
  const [group, setGroup] = useState<'К-1' | 'К-2' | 'К-3'>('К-1')
  const [lengthM, setLengthM] = useState(11.2)
  const [initThickness, setInitThickness] = useState<number | null>(8.6)
  const [isCorner, setIsCorner] = useState(false)
  const [isCrossing, setIsCrossing] = useState(false)
  const [isBandage, setIsBandage] = useState(false)
  const [isMeasurable, setIsMeasurable] = useState(true)
  const [newRepair, setNewRepair] = useState('')
  const [error, setError] = useState('')

  React.useEffect(() => {
    if (!open) return
    setError('')
    setNewRepair('')
    if (mode === 'edit' && editingPipe) {
      setLevel('pipe')
      setPv(editingPipe.pv)
      setLine(editingPipe.line)
      setPicket(editingPipe.picket)
      setLabel(editingPipe.label)
      setGroup(editingPipe.group)
      setLengthM(editingPipe.lengthM)
      setInitThickness(editingPipe.minThickness)
      setIsCorner(editingPipe.isCorner)
      setIsCrossing(editingPipe.isCrossing)
      setIsBandage(editingPipe.isBandage)
      setIsMeasurable(editingPipe.isMeasurable)
    } else {
      setLevel(defaultLevel)
      setPv(preset?.pv ?? (defaultLevel === 'pv' ? 'ПВ 3' : 'ПВ 1'))
      setLine(preset?.line ?? (defaultLevel === 'line' ? 'Линия 2' : 'Линия 1'))
      setPicket(preset?.picket ?? (defaultLevel === 'picket' ? 'ПК 7' : 'ПК 2'))
      setLabel(defaultLevel === 'pv' ? '3,0,1' : defaultLevel === 'picket' ? '1,7,1' : '1,2,2')
      setGroup('К-1')
      setLengthM(11.2)
      setInitThickness(8.6)
      setIsCorner(false)
      setIsCrossing(false)
      setIsBandage(false)
      setIsMeasurable(true)
    }
  }, [open, mode, defaultLevel, preset, editingPipe])

  const handleSubmit = () => {
    if (!pv.trim() || !line.trim() || !picket.trim() || !label.trim()) {
      setError('Заполните обязательные поля: Пульповод, Линия, Пикет и Обозначение трубы.')
      return
    }
    if (mode === 'edit' && editingPipe) {
      const updatedRepairs = newRepair.trim() ? [...editingPipe.repairs, newRepair.trim()] : editingPipe.repairs
      const turnedBefore = updatedRepairs.some((r) => /\bР(\/П)?\b/i.test(r))
      onUpdatePipe({
        ...editingPipe,
        pv: pv.trim(),
        line: line.trim(),
        picket: picket.trim(),
        label: label.trim(),
        group,
        lengthM,
        isCorner,
        isCrossing,
        isBandage,
        isMeasurable: isBandage ? false : isMeasurable,
        repairs: updatedRepairs,
        turnedBefore,
      })
      onClose()
      return
    }

    const dup = existingPipes.some(
      (p) => p.pv === pv.trim() && p.line === line.trim() && p.picket === picket.trim() && p.label === label.trim(),
    )
    if (dup) {
      setError(`Труба «${label.trim()}» уже существует в «${pv.trim()} → ${line.trim()} → ${picket.trim()}».`)
      return
    }

    const t = initThickness ?? 9.2
    const pts = isBandage || !isMeasurable ? [] : [t + 1.8, t + 1.2, t, t + 0.5, t + 1.6, t + 1.1, t + 0.4, t + 1.5]
    const created: PipeRecord = {
      id: `p-new-${Date.now()}`,
      pv: pv.trim(),
      line: line.trim(),
      picket: picket.trim(),
      pilot: pv.trim() === 'ПВ 1' && line.trim() === 'Линия 1',
      label: label.trim(),
      group,
      lengthM,
      coords: '64.64380, 30.74220',
      status: isBandage ? PIPE_STATUS.NODATA : PIPE_STATUS.OPERATE,
      recommendation: isBandage
        ? 'Соединение (без замеров)'
        : !isMeasurable
          ? 'Продолжить (по периодичности)'
          : 'Продолжить эксплуатацию',
      dueDate: isBandage ? '—' : '08.2027',
      remainingMonths: isBandage ? null : 8,
      minThickness: isBandage || !isMeasurable ? null : t,
      calcMode: isBandage
        ? 'Не рассчитывается'
        : !isMeasurable
          ? 'По периодичности (не измеряется)'
          : 'По нормативу',
      rateText: isBandage ? '—' : isCorner ? '4,5 × 1,4 = 6,30 мм/год' : '4,50 мм/год',
      isHistorical: false,
      turnedBefore: false,
      calcNote: 'Добавлено через справочник оборудования',
      deviationText: '',
      approaching: false,
      isCorner,
      isCrossing,
      isBandage,
      isMeasurable: isBandage ? false : isMeasurable,
      repairs: newRepair.trim() ? [newRepair.trim()] : ['12.26 М'],
      measuredAt: isBandage || !isMeasurable ? '—' : '10.12.2026',
      points: pts,
      origPoints: pts,
      editReasons: {},
    }
    onAddPipe(created)
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'edit' ? `Редактирование трубы ${editingPipe?.label ?? ''}` : 'Добавить объект в иерархию'}
      width={680}
      footer={
        <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
          <Button htmlType="button" styleType="secondary" size="m" onClick={onClose}>
            Отмена
          </Button>
          <Button htmlType="button" styleType="primary" size="m" onClick={handleSubmit}>
            {mode === 'edit' ? 'Сохранить изменения' : 'Добавить в иерархию'}
          </Button>
        </div>
      }
    >
      <div className="field-stack" style={{ gap: 14 }}>
        {mode === 'add' ? (
          <div className="modal-field">
            <span className="modal-field__label">Уровень создаваемого объекта</span>
            <Selector
              size="m"
              width="100%"
              value={level}
              items={[
                { label: 'Труба в существующем пикете', value: 'pipe' },
                { label: 'Новый пикет (+ стартовая труба)', value: 'picket' },
                { label: 'Новая линия (+ пикет и труба)', value: 'line' },
                { label: 'Новый пульповод (+ линия, пикет и труба)', value: 'pv' },
              ]}
              onChange={(v) => {
                const next = String(v) as 'pv' | 'line' | 'picket' | 'pipe'
                setLevel(next)
                if (next === 'pv') {
                  setPv('ПВ 3')
                  setLine('Линия 1')
                  setPicket('ПК 0')
                  setLabel('3,0,1')
                } else if (next === 'line') {
                  setLine('Линия 2')
                  setPicket('ПК 0')
                  setLabel('2,0,1')
                } else if (next === 'picket') {
                  setPicket('ПК 7')
                  setLabel('1,7,1')
                }
              }}
            />
          </div>
        ) : null}

        <div className="modal-form-section">
          <span className="modal-form-section__title">Расположение в иерархии</span>
          <div className="modal-grid-2">
            <div className="modal-field">
              <span className="modal-field__label">Пульповод *</span>
              <Input size="m" wrapperStyle={{ width: '100%' }} value={pv} onChange={(e) => setPv(e.target.value)} placeholder="ПВ 1" />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Линия *</span>
              <Input size="m" wrapperStyle={{ width: '100%' }} value={line} onChange={(e) => setLine(e.target.value)} placeholder="Линия 1" />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Пикет *</span>
              <Input size="m" wrapperStyle={{ width: '100%' }} value={picket} onChange={(e) => setPicket(e.target.value)} placeholder="ПК 2" />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Обозначение трубы *</span>
              <Input size="m" wrapperStyle={{ width: '100%' }} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="1,2,2" />
            </div>
          </div>
        </div>

        <div className="modal-form-section">
          <span className="modal-form-section__title">Технические параметры</span>
          <div className="modal-grid-2">
            <div className="modal-field">
              <span className="modal-field__label">Группа критичности</span>
              <Selector
                size="m"
                width="100%"
                value={group}
                items={[
                  { label: 'К-1 (замена 5 мм / разворот 6 мм)', value: 'К-1' },
                  { label: 'К-2 (замена 4 мм / разворот 5 мм)', value: 'К-2' },
                  { label: 'К-3 (замена 4 мм / разворот 4,5 мм)', value: 'К-3' },
                ]}
                onChange={(v) => setGroup(String(v) as 'К-1' | 'К-2' | 'К-3')}
              />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Длина трубы, м</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={lengthM}
                min={0.1}
                max={50}
                step={0.1}
                precision={2}
                onChange={(v) => setLengthM(typeof v === 'number' ? v : 11.2)}
              />
            </div>
            {mode === 'add' && !isBandage && isMeasurable ? (
              <div className="modal-field">
                <span className="modal-field__label">Начальная толщина стенки, мм</span>
                <InputNumber
                  size="m"
                  wrapperStyle={{ width: '100%' }}
                  value={initThickness}
                  min={1}
                  max={30}
                  step={0.1}
                  precision={1}
                  onChange={(v) => setInitThickness(typeof v === 'number' ? v : 8.6)}
                />
              </div>
            ) : null}
            <div className="modal-field">
              <span className="modal-field__label">Запись в историю ремонтов (опционально)</span>
              <Input
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={newRepair}
                placeholder="Например: 12.26 М или 05.26 Р"
                onChange={(e) => setNewRepair(e.target.value)}
              />
            </div>
          </div>

          <div className="flags-wrap" style={{ paddingTop: 4, gap: 14 }}>
            <Checkbox checked={isCorner} onChange={(c) => setIsCorner(c)}>
              Угловая
            </Checkbox>
            <Checkbox checked={isCrossing} onChange={(c) => setIsCrossing(c)}>
              Переезд
            </Checkbox>
            <Checkbox checked={isBandage} onChange={(c) => setIsBandage(c)}>
              Бандаж
            </Checkbox>
            <Checkbox checked={isMeasurable} disabled={isBandage} onChange={(c) => setIsMeasurable(c)}>
              Возможен замер УЗТ
            </Checkbox>
          </div>
        </div>

        {error ? (
          <InlineMessage status="error" type="colorful" closable={false} text={error} />
        ) : null}
      </div>
    </Modal>
  )
}
