import React, { useMemo, useState } from 'react'
import {
  Avatar,
  Button,
  DEFAULT_THEME,
  Divider,
  Drawer,
  EmptyContent,
  InlineMessage,
  InputSearch,
  NavigationBar,
  Selector,
  SideMenu,
  Table,
  Tabs,
  Tag,
  ThemeProvider,
  Tooltip,
  Typography,
} from 'svs-react-ui'
import type { SideMenuGroup, TabItem, TableColProps } from 'svs-react-ui'
import {
  AlertIconM,
  ArrowLeftRightIconM,
  ChartRiseIconM,
  ChartSquareBarIconM,
  ChevronDownIconM,
  ChevronRightIconM,
  ClockIconM,
  CogwheelIconM,
  DarkIconM,
  LightIconM,
  LockerIconM,
  MenuListIconM,
  PencilIconM,
  PipesIconM,
  PlusIconM,
  UploadIconM,
  WarningIconM,
} from 'svs-react-ui/icons'
import {
  INITIAL_PIPES,
  PIPE_STATUS,
  recalculatePipe,
  statusMeta,
  statusRank,
  type PipeRecord,
  type PipeStatusKind,
} from '../data/mockPipes'
import { PolarSectionSvg } from '../components/PolarSectionSvg'
import { EditPointModal } from '../components/SharedModals'
import {
  EquipmentDirectoryScreen,
  HierarchyObjectModal,
  RolesAccessScreen,
  ThresholdsDirectoryScreen,
  UploadScreen,
  WearDirectoryScreen,
  type UserRole,
} from '../components/TargetReferenceViews'

type ScreenId = 'matrix' | 'upload' | 'ref-equipment' | 'ref-wear' | 'ref-thresholds' | 'roles'
type KpiFilter = 'all' | 'replace' | 'turn' | 'approaching' | 'deviation' | 'historical'

interface FlatTreeRow {
  id: string
  level: 0 | 1 | 2 | 3
  label: string
  subtitle?: string
  group: string
  minThickness: number | null
  remainingMonths: number | null
  dueDate: string
  status: PipeStatusKind
  replaceCount: number
  turnCount: number
  hasChildren: boolean
  isExpanded: boolean
  pipe?: PipeRecord
}

const SCREEN_META: Record<ScreenId, { breadcrumb: string; title: string }> = {
  matrix: {
    breadcrumb: 'Матрица состояния',
    title: 'Матрица состояния пульповодов',
  },
  upload: {
    breadcrumb: 'Загрузка Excel',
    title: 'Загрузка замеров Excel',
  },
  'ref-equipment': {
    breadcrumb: 'Оборудование',
    title: 'Справочник оборудования',
  },
  'ref-wear': {
    breadcrumb: 'Износ и профили',
    title: 'Износ и профили',
  },
  'ref-thresholds': {
    breadcrumb: 'Толщины и уровни',
    title: 'Толщины и уровни',
  },
  roles: {
    breadcrumb: 'Роли и доступ',
    title: 'Роли и доступ',
  },
}

/** Strips internal spec/requirement tags from mock text so the UI stays business-clean. */
function cleanUiText(raw: string): string {
  return raw
    .replace(/\s*\([^)]*(?:CR-\d|FR-\d|A-\d)[^)]*\)/gi, '')
    .replace(/МНК\s*·\s*/gi, '')
    .replace(/\s*\(МНК\)/gi, '')
    .replace(/Правило\s+FR-[0-9.]+\s*\/\s*A-[0-9a-z]+:\s*/gi, '')
    .replace(/Предупреждение\s+CR-\d+:\s*/gi, '')
    .replace(/Секторный профиль\s+CR-\d+:\s*/gi, 'Секторный профиль: ')
    .replace(/\s*по\s+FR-[0-9.]+/gi, ' от даты монтажа')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

const USER_PROFILES: Record<
  UserRole,
  { fullName: string; shortName: string; login: string; roleLabel: string; authType: string }
> = {
  admin: {
    fullName: 'Иванов Алексей Сергеевич',
    shortName: 'Иванов А.С.',
    login: 'CORP\\ivanov_as',
    roleLabel: 'Администратор',
    authType: 'AD / LDAP · Активная сессия',
  },
  editor: {
    fullName: 'Петров Дмитрий Викторович',
    shortName: 'Петров Д.В.',
    login: 'CORP\\petrov_dv',
    roleLabel: 'Редактор',
    authType: 'AD / LDAP · Активная сессия',
  },
  viewer: {
    fullName: 'Сидоров Михаил Иванович',
    shortName: 'Сидоров М.И.',
    login: 'CORP\\sidorov_mi',
    roleLabel: 'Просмотр (только чтение)',
    authType: 'AD / LDAP · Активная сессия',
  },
}

const SystemEmblemSvg: React.FC = () => (
  <svg width="24" height="24" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <circle cx="14" cy="14" r="10.5" stroke="rgba(255,255,255,0.45)" strokeWidth="2.4" />
    <path
      d="M14 3.5 A10.5 10.5 0 0 1 24.5 14"
      stroke="#ffffff"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <path
      d="M24.5 14 A10.5 10.5 0 0 1 14 24.5"
      stroke="#7dd3fc"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <circle cx="14" cy="14" r="4.5" fill="rgba(255,255,255,0.18)" stroke="#ffffff" strokeWidth="1.8" />
    <circle cx="14" cy="14" r="1.8" fill="#ffffff" />
  </svg>
)

function buildFlatRows(
  pipes: PipeRecord[],
  sortBy: 'criticality' | 'name',
  expandedIds: Set<string>,
): FlatTreeRow[] {
  const pvMap = new Map<string, PipeRecord[]>()
  for (const pipe of pipes) {
    const list = pvMap.get(pipe.pv) ?? []
    list.push(pipe)
    pvMap.set(pipe.pv, list)
  }

  const agg = (items: PipeRecord[]) => {
    const worst = items.toSorted((a, b) => statusRank(a.status) - statusRank(b.status))[0]
    const mins = items.map((p) => p.minThickness).filter((v): v is number => v !== null)
    const rems = items.map((p) => p.remainingMonths).filter((v): v is number => v !== null)
    return {
      status: worst?.status ?? PIPE_STATUS.NODATA,
      minThickness: mins.length ? Math.min(...mins) : null,
      remainingMonths: rems.length ? Math.min(...rems) : null,
      replaceCount: items.filter((p) => p.status === PIPE_STATUS.REPLACE).length,
      turnCount: items.filter((p) => p.status === PIPE_STATUS.TURN).length,
    }
  }

  const pvEntries = Array.from(pvMap.entries()).toSorted((a, b) => {
    if (sortBy === 'name') return a[0].localeCompare(b[0], 'ru')
    return statusRank(agg(a[1]).status) - statusRank(agg(b[1]).status)
  })

  const flat: FlatTreeRow[] = []

  for (const [pvName, pvPipes] of pvEntries) {
    const pvId = `pv-${pvName}`
    const pvAgg = agg(pvPipes)
    const pvOpen = expandedIds.has(pvId)
    flat.push({
      id: pvId,
      level: 0,
      label: pvName,
      subtitle: `Труб: ${pvPipes.length}`,
      group: pvPipes[0]?.group ?? 'К-1',
      minThickness: pvAgg.minThickness,
      remainingMonths: pvAgg.remainingMonths,
      dueDate: pvAgg.replaceCount > 0 ? 'Срочно' : 'По плану',
      status: pvAgg.status,
      replaceCount: pvAgg.replaceCount,
      turnCount: pvAgg.turnCount,
      hasChildren: true,
      isExpanded: pvOpen,
    })

    if (!pvOpen) continue

    const lineMap = new Map<string, PipeRecord[]>()
    for (const p of pvPipes) {
      const list = lineMap.get(p.line) ?? []
      list.push(p)
      lineMap.set(p.line, list)
    }

    for (const [lineName, linePipes] of lineMap.entries()) {
      const lineId = `line-${pvName}-${lineName}`
      const lineAgg = agg(linePipes)
      const lineOpen = expandedIds.has(lineId)
      flat.push({
        id: lineId,
        level: 1,
        label: lineName,
        subtitle: `Труб: ${linePipes.length}`,
        group: '—',
        minThickness: lineAgg.minThickness,
        remainingMonths: lineAgg.remainingMonths,
        dueDate: lineAgg.replaceCount > 0 ? 'Срочно' : 'По плану',
        status: lineAgg.status,
        replaceCount: lineAgg.replaceCount,
        turnCount: lineAgg.turnCount,
        hasChildren: true,
        isExpanded: lineOpen,
      })

      if (!lineOpen) continue

      const picketMap = new Map<string, PipeRecord[]>()
      for (const p of linePipes) {
        const list = picketMap.get(p.picket) ?? []
        list.push(p)
        picketMap.set(p.picket, list)
      }

      const picketEntries = Array.from(picketMap.entries()).toSorted((a, b) => {
        if (sortBy === 'name') return a[0].localeCompare(b[0], 'ru')
        return statusRank(agg(a[1]).status) - statusRank(agg(b[1]).status)
      })

      for (const [picketName, pkPipes] of picketEntries) {
        const pkId = `pk-${pvName}-${lineName}-${picketName}`
        const pkAgg = agg(pkPipes)
        const pkOpen = expandedIds.has(pkId)
        flat.push({
          id: pkId,
          level: 2,
          label: picketName,
          subtitle: `Труб: ${pkPipes.length}`,
          group: '—',
          minThickness: pkAgg.minThickness,
          remainingMonths: pkAgg.remainingMonths,
          dueDate: pkAgg.replaceCount > 0 ? 'Срочно' : 'По плану',
          status: pkAgg.status,
          replaceCount: pkAgg.replaceCount,
          turnCount: pkAgg.turnCount,
          hasChildren: true,
          isExpanded: pkOpen,
        })

        if (!pkOpen) continue

        const sortedPipes = pkPipes.toSorted((a, b) => {
          if (sortBy === 'name') return a.label.localeCompare(b.label, 'ru')
          return statusRank(a.status) - statusRank(b.status)
        })

        for (const p of sortedPipes) {
          flat.push({
            id: p.id,
            level: 3,
            label: `Труба ${p.label}`,
            subtitle: cleanUiText(p.calcMode),
            group: p.group,
            minThickness: p.minThickness,
            remainingMonths: p.remainingMonths,
            dueDate: p.dueDate,
            status: p.status,
            replaceCount: p.status === PIPE_STATUS.REPLACE ? 1 : 0,
            turnCount: p.status === PIPE_STATUS.TURN ? 1 : 0,
            hasChildren: false,
            isExpanded: false,
            pipe: p,
          })
        }
      }
    }
  }

  return flat
}

export const TargetPrototype: React.FC = () => {
  const [isDark, setIsDark] = useState(false)
  const [role, setRole] = useState<UserRole>('admin')
  const [activeScreen, setActiveScreen] = useState<ScreenId>('matrix')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [menuSyncNonce, setMenuSyncNonce] = useState(0)

  const [pipes, setPipes] = useState<PipeRecord[]>(INITIAL_PIPES)
  const [previousPipesSnapshot, setPreviousPipesSnapshot] = useState<PipeRecord[] | null>(null)
  const [kpiFilter, setKpiFilter] = useState<KpiFilter>('all')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<'criticality' | 'name'>('criticality')

  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () =>
      new Set([
        'pv-ПВ 1',
        'line-ПВ 1-Линия 1',
        'pk-ПВ 1-Линия 1-ПК 0 (Стена ПНС)',
        'pk-ПВ 1-Линия 1-ПК 1',
        'pk-ПВ 1-Линия 1-ПК 2',
      ]),
  )

  const [selectedPipeId, setSelectedPipeId] = useState<string | null>(null)
  const [editPointState, setEditPointState] = useState<{ pipeId: string; index: number } | null>(null)

  const [hierarchyModal, setHierarchyModal] = useState<{
    open: boolean
    mode: 'add' | 'edit'
    defaultLevel: 'pv' | 'line' | 'picket' | 'pipe'
    preset?: { pv?: string; line?: string; picket?: string }
    editingPipe?: PipeRecord | null
  }>({ open: false, mode: 'add', defaultLevel: 'pipe' })

  const canEdit = role !== 'viewer'

  const navigateProgrammatically = (next: ScreenId) => {
    setActiveScreen(next)
    setMenuSyncNonce((n) => n + 1)
    setMobileMenuOpen(false)
  }

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const scopedPipes = pipes
  const currentUser = USER_PROFILES[role]

  const kpi = useMemo(() => {
    const total = Math.max(1, scopedPipes.length)
    const replace = scopedPipes.filter((p) => p.status === PIPE_STATUS.REPLACE).length
    const turn = scopedPipes.filter((p) => p.status === PIPE_STATUS.TURN).length
    const approaching = scopedPipes.filter((p) => p.approaching).length
    const deviation = scopedPipes.filter((p) => Boolean(p.deviationText)).length
    const historical = scopedPipes.filter((p) => p.isHistorical).length
    return { total, count: scopedPipes.length, replace, turn, approaching, deviation, historical }
  }, [scopedPipes])

  const filteredPipes = useMemo(() => {
    return scopedPipes.filter((p) => {
      if (kpiFilter === 'replace' && p.status !== PIPE_STATUS.REPLACE) return false
      if (kpiFilter === 'turn' && p.status !== PIPE_STATUS.TURN) return false
      if (kpiFilter === 'approaching' && !p.approaching) return false
      if (kpiFilter === 'deviation' && !p.deviationText) return false
      if (kpiFilter === 'historical' && !p.isHistorical) return false
      if (search.trim()) {
        const q = search.trim().toLowerCase()
        const hay = `${p.pv} ${p.line} ${p.picket} ${p.label} ${p.recommendation}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [scopedPipes, kpiFilter, search])

  const flatRows = useMemo(
    () => buildFlatRows(filteredPipes, sortBy, expandedIds),
    [filteredPipes, sortBy, expandedIds],
  )

  const selectedPipe = useMemo(
    () => pipes.find((p) => p.id === selectedPipeId) ?? null,
    [pipes, selectedPipeId],
  )

  const editingPointPipe = useMemo(
    () => (editPointState ? pipes.find((p) => p.id === editPointState.pipeId) ?? null : null),
    [pipes, editPointState],
  )

  const handleSavePoint = (pipeId: string, pointIndex: number, value: number | null, reason: string) => {
    setPipes((prev) =>
      prev.map((p) => {
        if (p.id !== pipeId) return p
        const nextPoints = p.points.map((pt, idx) => (idx === pointIndex ? value : pt))
        return recalculatePipe({
          ...p,
          points: nextPoints,
          editReasons: { ...p.editReasons, [pointIndex]: reason },
        })
      }),
    )
  }

  const handleAddPipe = (created: PipeRecord) => {
    const calculated = recalculatePipe(created)
    setPipes((prev) => [...prev, calculated])
    setExpandedIds((prev) => {
      const next = new Set(prev)
      next.add(`pv-${calculated.pv}`)
      next.add(`line-${calculated.pv}-${calculated.line}`)
      next.add(`pk-${calculated.pv}-${calculated.line}-${calculated.picket}`)
      return next
    })
  }

  const handleUpdatePipe = (updated: PipeRecord) => {
    setPipes((prev) => prev.map((p) => (p.id === updated.id ? recalculatePipe(updated) : p)))
  }

  const handleDeletePipe = (pipeId: string) => {
    setPipes((prev) => prev.filter((p) => p.id !== pipeId))
    if (selectedPipeId === pipeId) setSelectedPipeId(null)
  }

  const handleCascadeDeletePicket = (pv: string, line: string, picket: string) => {
    setPipes((prev) => prev.filter((p) => !(p.pv === pv && p.line === line && p.picket === picket)))
  }

  const handleTransferPipe = (
    pipeId: string,
    targetPv: string,
    targetLine: string,
    targetPicket: string,
  ) => {
    setPipes((prev) => {
      setPreviousPipesSnapshot(prev)
      return prev.map((p) =>
        p.id === pipeId
          ? {
              ...p,
              pv: targetPv,
              line: targetLine,
              picket: targetPicket,
              pilot: targetPv === 'ПВ 1' && targetLine === 'Линия 1',
            }
          : p,
      )
    })
  }

  const handleMovePicket = (
    fromPv: string,
    fromLine: string,
    picketName: string,
    toPv: string,
    toLine: string,
  ) => {
    setPipes((prev) => {
      setPreviousPipesSnapshot(prev)
      return prev.map((p) =>
        p.pv === fromPv && p.line === fromLine && p.picket === picketName
          ? { ...p, pv: toPv, line: toLine, pilot: toPv === 'ПВ 1' && toLine === 'Линия 1' }
          : p,
      )
    })
  }

  const handleMoveLine = (fromPv: string, lineName: string, toPv: string) => {
    setPipes((prev) => {
      setPreviousPipesSnapshot(prev)
      return prev.map((p) =>
        p.pv === fromPv && p.line === lineName
          ? { ...p, pv: toPv, pilot: toPv === 'ПВ 1' && lineName === 'Линия 1' }
          : p,
      )
    })
  }

  const handleUndoMove = () => {
    if (!previousPipesSnapshot) return
    setPipes(previousPipesSnapshot)
    setPreviousPipesSnapshot(null)
  }

  const wrapMenuIcon = (id: ScreenId, tooltip: string, iconEl: React.ReactNode) => (
    <span
      title={sidebarCollapsed ? tooltip : undefined}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: activeScreen === id ? '#ffffff' : '#dbeafe',
        fontSize: 20,
        flexShrink: 0,
      }}
    >
      {iconEl}
    </span>
  )

  // No popupContent prop: prevents SVS Popup tooltips from lingering and stacking on rapid mouse hover
  const sideMenuData: SideMenuGroup[] = [
    {
      key: 'main',
      label: 'Мониторинг',
      items: [
        {
          key: 'matrix',
          title: 'Матрица состояния',
          description: 'ПВ → Линия → Пикет → Труба',
          icon: wrapMenuIcon('matrix', 'Матрица состояния', <ChartSquareBarIconM />),
        },
        {
          key: 'upload',
          title: 'Загрузка Excel',
          description: 'Импорт замеров',
          icon: wrapMenuIcon('upload', 'Загрузка Excel', <UploadIconM />),
        },
      ],
    },
    {
      key: 'refs',
      label: 'Справочники',
      items: [
        {
          key: 'ref-equipment',
          title: 'Оборудование',
          description: '4 уровня иерархии',
          icon: wrapMenuIcon('ref-equipment', 'Оборудование', <PipesIconM />),
        },
        {
          key: 'ref-wear',
          title: 'Износ и профили',
          description: 'Каскад',
          icon: wrapMenuIcon('ref-wear', 'Износ и профили', <ChartRiseIconM />),
        },
        {
          key: 'ref-thresholds',
          title: 'Толщины и уровни',
          description: 'Пороги',
          icon: wrapMenuIcon('ref-thresholds', 'Толщины и уровни', <CogwheelIconM />),
        },
      ],
    },
    {
      key: 'admin',
      label: 'Администрирование',
      items: [
        {
          key: 'roles',
          title: 'Роли и доступ',
          description: 'AD / LDAP и локальные',
          icon: wrapMenuIcon('roles', 'Роли и доступ', <LockerIconM />),
        },
      ],
    },
  ]

  const matrixCols: TableColProps<FlatTreeRow>[] = [
    {
      name: 'label',
      title: 'Пульповод → Линия → Пикет → Труба',
      width: 270,
      render: (_, row) => {
        const indent = row.level * 18
        return (
          <div style={{ paddingLeft: indent, display: 'flex', alignItems: 'center', gap: 6 }}>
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
              {row.subtitle ? (
                <Typography styleType="caption-2">{row.subtitle}</Typography>
              ) : null}
            </div>
          </div>
        )
      },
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
            {row.pipe?.deviationText ? (
              <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
                Отклонение
              </Tag.StatusTag>
            ) : null}
            {row.pipe?.approaching ? (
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
    {
      name: 'dueDate',
      title: 'Срок ТОиР',
      width: 98,
    },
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
              onClick={() => setSelectedPipeId(row.pipe!.id)}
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
                  setHierarchyModal({
                    open: true,
                    mode: 'edit',
                    defaultLevel: 'pipe',
                    editingPipe: row.pipe,
                  })
                }
              />
            ) : null}
          </div>
        ) : (
          <Button
            htmlType="button"
            styleType="link"
            size="s"
            onClick={() => toggleExpand(row.id)}
          >
            {row.isExpanded ? 'Свернуть' : 'Раскрыть'}
          </Button>
        ),
    },
  ]

  const pointCols: TableColProps<{
    idx: number
    point: string
    angle: string
    value: number | null
    orig: number | null
    reason: string
  }>[] = [
    { name: 'point', title: 'Точка', width: 70 },
    { name: 'angle', title: 'Угол', width: 95 },
    {
      name: 'value',
      title: 'Толщина',
      width: 115,
      render: (val) =>
        val === null ? (
          <Tag.StatusTag status="neutral" variant="outline" size="s" closable={false}>
            Нет доступа
          </Tag.StatusTag>
        ) : (
          <b>{Number(val).toFixed(1)} мм</b>
        ),
    },
    {
      name: 'reason',
      title: 'Источник',
      render: (val, r) =>
        val ? (
          <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
            Правка (было {r.orig ?? 'Н/Д'}): {String(val)}
          </Tag.StatusTag>
        ) : (
          <Typography styleType="caption-1">Импорт Excel</Typography>
        ),
    },
    {
      name: 'idx',
      title: '',
      width: 90,
      render: (_, r) =>
        canEdit ? (
          <Button
            htmlType="button"
            styleType="link"
            size="s"
            onClick={() => selectedPipe && setEditPointState({ pipeId: selectedPipe.id, index: r.idx })}
          >
            Править
          </Button>
        ) : null,
    },
  ]

  const screenInfo = SCREEN_META[activeScreen]

  const kpiCards: {
    id: KpiFilter
    label: string
    value: number
    tone: 'danger' | 'warning' | 'accent' | 'info' | 'success'
    icon: React.ReactNode
    delta: string
    foot: string
  }[] = [
    {
      id: 'replace',
      label: 'Требуется замена',
      value: kpi.replace,
      tone: 'danger',
      icon: <AlertIconM />,
      delta: `${Math.round((kpi.replace / kpi.total) * 100)}% участка`,
      foot: 'Критический приоритет ТОиР',
    },
    {
      id: 'turn',
      label: 'Требуется разворот',
      value: kpi.turn,
      tone: 'warning',
      icon: <ArrowLeftRightIconM />,
      delta: `${Math.round((kpi.turn / kpi.total) * 100)}% участка`,
      foot: 'Первичный разворот на 180°',
    },
    {
      id: 'approaching',
      label: 'Приближается ≤ 6 мес.',
      value: kpi.approaching,
      tone: 'accent',
      icon: <ClockIconM />,
      delta: 'Горизонт N',
      foot: 'Запланировать в ближайший ремонт',
    },
    {
      id: 'deviation',
      label: 'Отклонения от прогноза',
      value: kpi.deviation,
      tone: 'info',
      icon: <WarningIconM />,
      delta: '|Δ| > 1,5 мм',
      foot: 'Расхождение факта с прогнозом',
    },
    {
      id: 'historical',
      label: 'По истории замеров',
      value: kpi.historical,
      tone: 'success',
      icon: <ChartRiseIconM />,
      delta: `${Math.round((kpi.historical / kpi.total) * 100)}% труб`,
      foot: 'Расчёт по ≥ 3 годам замеров',
    },
  ]

  const handleToggleKpi = (target: KpiFilter) => {
    setKpiFilter((prev) => (prev === target ? 'all' : target))
  }

  return (
    <ThemeProvider theme={DEFAULT_THEME} dark={isDark}>
      <div className={`app-root${isDark ? ' app-root--dark' : ''}`}>
        <div className="app-shell-with-sidebar">
          {/* Левая сворачиваемая панель навигации */}
          <div className="sidebar-rail">
            <div
              className={`sidebar-brand${sidebarCollapsed ? ' sidebar-brand--collapsed' : ''}`}
              title="Пульповоды — Контроль износа"
            >
              <div className="sidebar-brand__logo">
                <SystemEmblemSvg />
              </div>
              {!sidebarCollapsed ? (
                <div className="sidebar-brand__text">
                  <span className="sidebar-brand__title">Пульповоды</span>
                  <span className="sidebar-brand__subtitle">Контроль износа</span>
                </div>
              ) : null}
            </div>

            <div className="sidebar-menu-body">
              <SideMenu
                key={menuSyncNonce}
                data={sideMenuData}
                defaultCollapsed={sidebarCollapsed}
                showToggle
                closeText="Свернуть меню"
                defaultSelectedKeys={[activeScreen]}
                onToggle={() => setSidebarCollapsed((c) => !c)}
                onItemClick={(item) => setActiveScreen(String(item.key) as ScreenId)}
              />
            </div>
          </div>

          {/* Основная рабочая область */}
          <div className="app-main-col">
            <div className="nav-bar-wrap">
              <div className="desktop-topbar">
                <NavigationBar
                  items={[{ title: 'Пульповоды' }, { title: screenInfo.breadcrumb }]}
                  title={screenInfo.title}
                  rightContent={
                    <div className="toolbar-group" style={{ flexWrap: 'nowrap', gap: 12 }}>
                      <Button
                        htmlType="button"
                        styleType="secondary"
                        size="s"
                        beforeContent={isDark ? <LightIconM /> : <DarkIconM />}
                        onClick={() => setIsDark((d) => !d)}
                      >
                        {isDark ? 'Светлая тема' : 'Тёмная тема'}
                      </Button>

                      <Tooltip
                        placement="bottom-left"
                        autoPosition
                        appendToBody
                        mouseEnterDelay={0.15}
                        mouseLeaveDelay={0.1}
                        title={currentUser.fullName}
                        content={
                          <div className="field-stack" style={{ gap: 2 }}>
                            <span>Учётная запись: {currentUser.login}</span>
                            <span>Роль: {currentUser.roleLabel}</span>
                            <span>{currentUser.authType}</span>
                          </div>
                        }
                      >
                        <span
                          style={{ display: 'inline-flex', cursor: 'pointer' }}
                          aria-label={`Пользователь: ${currentUser.fullName} (${currentUser.roleLabel})`}
                        >
                          <Avatar size="m" alt={currentUser.fullName} status="success" />
                        </span>
                      </Tooltip>
                    </div>
                  }
                />
              </div>

              <div className="mobile-topbar">
                <div className="toolbar-row" style={{ gap: 8 }}>
                  <div className="toolbar-group" style={{ gap: 8 }}>
                    <Button
                      htmlType="button"
                      styleType="secondary"
                      size="s"
                      aria-label="Открыть меню навигации"
                      beforeContent={<MenuListIconM />}
                      onClick={() => setMobileMenuOpen(true)}
                    >
                      Меню
                    </Button>
                    <Typography styleType="subtitle-1" weight="bold">
                      {screenInfo.breadcrumb}
                    </Typography>
                  </div>
                  <div className="toolbar-group" style={{ gap: 6 }}>
                    <Button
                      htmlType="button"
                      styleType="secondary"
                      size="s"
                      aria-label={isDark ? 'Включить светлую тему' : 'Включить тёмную тему'}
                      beforeContent={isDark ? <LightIconM /> : <DarkIconM />}
                      onClick={() => setIsDark((d) => !d)}
                    />
                    <Tooltip
                      placement="bottom-left"
                      autoPosition
                      appendToBody
                      mouseEnterDelay={0.15}
                      mouseLeaveDelay={0.1}
                      title={currentUser.fullName}
                      content={`${currentUser.login} · ${currentUser.roleLabel}`}
                    >
                      <span style={{ display: 'inline-flex', cursor: 'pointer' }}>
                        <Avatar size="s" alt={currentUser.fullName} status="success" />
                      </span>
                    </Tooltip>
                  </div>
                </div>
              </div>
            </div>

            <main className="app-content">
              {activeScreen === 'matrix' ? (
                <>
                  {/* Сводные KPI-карточки */}
                  <section className="kpi-grid-5" aria-label="Сводка состояния пульповодов">
                    {kpiCards.map((card) => {
                      const pct = Math.min(100, Math.round((card.value / kpi.total) * 100))
                      const selected = kpiFilter === card.id
                      return (
                        <button
                          key={card.id}
                          type="button"
                          className={`kpi-card kpi-card--${card.tone}${selected ? ' kpi-card--selected' : ''}`}
                          onClick={() => handleToggleKpi(card.id)}
                          aria-pressed={selected}
                        >
                          <div className="kpi-card__top">
                            <span className="kpi-card__label">{card.label}</span>
                            <span className={`kpi-card__icon kpi-card__icon--${card.tone}`}>
                              {card.icon}
                            </span>
                          </div>
                          <div className="kpi-card__value-row">
                            <span className={`kpi-card__value kpi-card__value--${card.tone}`}>
                              {card.value}
                            </span>
                            <span className="kpi-card__delta">{card.delta}</span>
                          </div>
                          <div className="kpi-card__bar">
                            <div
                              className={`kpi-card__bar-fill kpi-card__bar-fill--${card.tone}`}
                              style={{ width: `${Math.max(pct, card.value > 0 ? 12 : 0)}%` }}
                            />
                          </div>
                          <span className="kpi-card__foot">
                            {selected ? 'Активный фильтр · нажмите для сброса' : card.foot}
                          </span>
                        </button>
                      )
                    })}
                  </section>

                  {/* Матрица состояния */}
                  <section className="surface-panel surface-panel--flush">
                    <div className="status-tabs">
                      <div className="status-tabs__scroll">
                        <Tabs
                          activeKey={kpiFilter}
                          onChange={(k) => setKpiFilter(String(k) as KpiFilter)}
                          size="s"
                          className="status-tabs__control"
                          items={
                            [
                              { key: 'all', label: `Все (${kpi.count})` },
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
                            onClick={() =>
                              setHierarchyModal({
                                open: true,
                                mode: 'add',
                                defaultLevel: 'pipe',
                              })
                            }
                          >
                            Добавить объект
                          </Button>
                        ) : null}
                      </div>

                      {flatRows.length === 0 ? (
                        <EmptyContent
                          title="По выбранным условиям трубы не найдены"
                          description="Сбросьте фильтр, уточните строку поиска или загрузите файл замеров."
                          afterContent={
                            <Button
                              htmlType="button"
                              styleType="primary"
                              size="m"
                              onClick={() => {
                                setKpiFilter('all')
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
                            cols={matrixCols}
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
                </>
              ) : null}

              {activeScreen === 'upload' ? <UploadScreen role={role} /> : null}

              {activeScreen === 'ref-equipment' ? (
                <EquipmentDirectoryScreen
                  role={role}
                  pipes={pipes}
                  onOpenAddModal={(defaultLevel, preset) =>
                    setHierarchyModal({
                      open: true,
                      mode: 'add',
                      defaultLevel,
                      preset,
                    })
                  }
                  onEditPipe={(pipe) =>
                    setHierarchyModal({
                      open: true,
                      mode: 'edit',
                      defaultLevel: 'pipe',
                      editingPipe: pipe,
                    })
                  }
                  onDeletePipe={handleDeletePipe}
                  onCascadeDeletePicket={handleCascadeDeletePicket}
                  onTransferPipe={handleTransferPipe}
                  onMovePicket={handleMovePicket}
                  onMoveLine={handleMoveLine}
                  onUndoLastMove={handleUndoMove}
                  canUndoMove={Boolean(previousPipesSnapshot)}
                />
              ) : null}

              {activeScreen === 'ref-wear' ? <WearDirectoryScreen role={role} /> : null}

              {activeScreen === 'ref-thresholds' ? <ThresholdsDirectoryScreen role={role} /> : null}

              {activeScreen === 'roles' ? (
                <RolesAccessScreen role={role} onChangePreviewRole={setRole} />
              ) : null}
            </main>
          </div>
        </div>

        {/* Мобильная навигация */}
        <Drawer
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          placement="left"
          width={300}
          title="Навигация · Пульповоды"
        >
          <div className="field-stack" style={{ gap: 8 }}>
            {(
              [
                ['matrix', 'Матрица состояния'],
                ['upload', 'Загрузка Excel'],
                ['ref-equipment', 'Оборудование'],
                ['ref-wear', 'Износ и профили'],
                ['ref-thresholds', 'Толщины и уровни'],
                ['roles', 'Роли и доступ'],
              ] as [ScreenId, string][]
            ).map(([id, title]) => (
              <Button
                key={id}
                htmlType="button"
                styleType={activeScreen === id ? 'primary' : 'secondary'}
                size="m"
                width="100%"
                onClick={() => navigateProgrammatically(id)}
              >
                {title}
              </Button>
            ))}
          </div>
        </Drawer>

        {/* Паспорт трубы */}
        <Drawer
          open={Boolean(selectedPipe)}
          onClose={() => setSelectedPipeId(null)}
          placement="right"
          width={680}
          title={selectedPipe ? `Паспорт трубы ${selectedPipe.label}` : 'Паспорт трубы'}
        >
          {selectedPipe ? (
            <div className="field-stack" style={{ gap: 14 }}>
              <div className="toolbar-row">
                <Typography styleType="body-2">
                  {selectedPipe.pv} → {selectedPipe.line} → {selectedPipe.picket}
                </Typography>
                <div className="toolbar-group" style={{ gap: 6 }}>
                  <Tag.StatusTag
                    status={statusMeta(selectedPipe.status).tagStatus}
                    variant="outline"
                    size="m"
                    closable={false}
                  >
                    {selectedPipe.recommendation}
                  </Tag.StatusTag>
                  {canEdit ? (
                    <Button
                      htmlType="button"
                      styleType="secondary"
                      size="s"
                      beforeContent={<PencilIconM />}
                      onClick={() =>
                        setHierarchyModal({
                          open: true,
                          mode: 'edit',
                          defaultLevel: 'pipe',
                          editingPipe: selectedPipe,
                        })
                      }
                    >
                      Атрибуты
                    </Button>
                  ) : null}
                </div>
              </div>

              {selectedPipe.deviationText ? (
                <InlineMessage
                  status="error"
                  type="colorful"
                  closable={false}
                  text={`Отклонение от прогноза: ${selectedPipe.deviationText}`}
                />
              ) : null}
              {selectedPipe.calcNote ? (
                <InlineMessage
                  status="info"
                  type="colorful"
                  closable={false}
                  text={cleanUiText(selectedPipe.calcNote)}
                />
              ) : null}

              <div className="meta-grid-3">
                <div className="meta-cell">
                  <Typography styleType="caption-2">Мин. толщина</Typography>
                  <Typography styleType="subtitle-1" weight="bold">
                    {selectedPipe.minThickness !== null ? `${selectedPipe.minThickness.toFixed(1)} мм` : '—'}
                  </Typography>
                </div>
                <div className="meta-cell">
                  <Typography styleType="caption-2">Крайний срок ТОиР</Typography>
                  <Typography styleType="subtitle-1" weight="bold">
                    {selectedPipe.dueDate}
                  </Typography>
                </div>
                <div className="meta-cell">
                  <Typography styleType="caption-2">Группа / Длина</Typography>
                  <Typography styleType="subtitle-1" weight="bold">
                    {selectedPipe.group} · {selectedPipe.lengthM} м
                  </Typography>
                </div>
                <div className="meta-cell">
                  <Typography styleType="caption-2">Режим расчёта</Typography>
                  <Typography styleType="caption-1" weight="semibold">
                    {cleanUiText(selectedPipe.calcMode)}
                  </Typography>
                </div>
                <div className="meta-cell">
                  <Typography styleType="caption-2">Скорость износа</Typography>
                  <Typography styleType="caption-1" weight="semibold">
                    {cleanUiText(selectedPipe.rateText)}
                  </Typography>
                </div>
                <div className="meta-cell">
                  <Typography styleType="caption-2">История ремонтов</Typography>
                  <Typography styleType="caption-1" weight="semibold">
                    {selectedPipe.repairs.join(' · ') || 'Нет'}
                  </Typography>
                </div>
              </div>

              {selectedPipe.points.length > 0 ? (
                <>
                  <Divider />
                  <div className="polar-layout">
                    <PolarSectionSvg pipe={selectedPipe} />
                    <div className="field-stack" style={{ gap: 6 }}>
                      <Typography styleType="subtitle-1" weight="bold">
                        Схема точек сечения
                      </Typography>
                      <Typography styleType="body-2">
                        Сетка замеров смещена на полшага (+22,5° для N=8) от «12 часов» для симметрии относительно вертикальной и горизонтальной осей.
                      </Typography>
                      <Typography styleType="caption-1">
                        Последний замер: <b>{selectedPipe.measuredAt}</b> · Координаты: {selectedPipe.coords}
                      </Typography>
                    </div>
                  </div>
                  <Divider />
                  <Typography styleType="subtitle-1" weight="bold">
                    Таблица замеров и корректировка
                  </Typography>
                  <Table
                    cols={pointCols}
                    data={selectedPipe.points.map((v, idx) => ({
                      idx,
                      point: `Т.${idx + 1}`,
                      angle: `${(idx * 45 + 22.5).toFixed(1)}°`,
                      value: v,
                      orig: selectedPipe.origPoints[idx],
                      reason: selectedPipe.editReasons[idx] ?? '',
                    }))}
                    keyName="idx"
                    hiddenHeader
                    hiddenFooter
                    size="s"
                    width="100%"
                  />
                </>
              ) : (
                <InlineMessage
                  status="info"
                  type="default"
                  closable={false}
                  text="Для данной трубы/соединения замеры УЗТ по точкам не ведутся (расчёт выполняется по периодичности от даты монтажа)."
                />
              )}
            </div>
          ) : null}
        </Drawer>

        {/* Модальные окна */}
        <EditPointModal
          open={Boolean(editPointState)}
          pipe={editingPointPipe}
          pointIndex={editPointState?.index ?? null}
          onClose={() => setEditPointState(null)}
          onSave={handleSavePoint}
        />

        <HierarchyObjectModal
          open={hierarchyModal.open}
          mode={hierarchyModal.mode}
          defaultLevel={hierarchyModal.defaultLevel}
          preset={hierarchyModal.preset}
          editingPipe={hierarchyModal.editingPipe}
          existingPipes={pipes}
          onClose={() => setHierarchyModal((prev) => ({ ...prev, open: false }))}
          onAddPipe={handleAddPipe}
          onUpdatePipe={handleUpdatePipe}
        />
      </div>
    </ThemeProvider>
  )
}
