import React, { useMemo, useState } from 'react'
import {
  Avatar,
  Button,
  DEFAULT_THEME,
  Drawer,
  EmptyContent,
  InlineMessage,
  InputSearch,
  NavigationBar,
  SideMenu,
  Switch,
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
  CheckIconM,
  ChevronDownIconM,
  ChevronRightIconM,
  CogwheelIconM,
  DarkIconM,
  LightIconM,
  LockerIconM,
  MenuListIconM,
  PipesIconM,
  UploadIconM,
  WarningIconM,
} from 'svs-react-ui/icons'
import { DiffBox, DiffPill } from './DiffBadge'
import { ForecastChart24m } from './ForecastChart24m'
import {
  buildForecast24m,
  CHANGES_CATALOG,
  formatMonthFullRu,
  INITIAL_PIPES,
  INITIAL_THRESHOLDS,
  pipeMatchesForecastMonth,
  TODAY_RU,
  type MockPipe,
  type PipeStatusCode,
  type ScreenId,
  type ThresholdGroup,
} from './mockData'
import { PipePassportDrawer } from './PipePassportDrawer'
import { EquipmentView, ExcelUploadView, ThresholdsView, WearProfilesView } from './SecondaryScreens'

type MatrixFilterKey = 'all' | 'replace' | 'turn' | 'operate' | 'error' | 'coverage_missing'

interface FlatRow {
  id: string
  level: 0 | 1 | 2 | 3
  label: string
  subtitle?: string
  status: PipeStatusCode
  isEmergency?: boolean
  hasError?: boolean
  hasNegDyn?: boolean
  approaching?: 'replace' | 'turn' | null
  minThickness: number | null
  remainingMonths: number | null
  dueDate: string
  replaceCount: number
  turnCount: number
  hasChildren: boolean
  isExpanded: boolean
  pipe?: MockPipe
}

const naturalCollator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' })

const SCREEN_META: Record<ScreenId, { breadcrumb: string; title: string }> = {
  matrix: { breadcrumb: 'Матрица состояния', title: 'Матрица состояния пульповодов' },
  upload: { breadcrumb: 'Загрузка Excel', title: 'Загрузка замеров Excel' },
  'ref-equipment': { breadcrumb: 'Оборудование', title: 'Справочник оборудования' },
  'ref-wear': { breadcrumb: 'Износ и профили', title: 'Износ и профили' },
  'ref-thresholds': { breadcrumb: 'Толщины и уровни', title: 'Толщины и уровни' },
  roles: { breadcrumb: 'Роли и доступ', title: 'Роли и доступ' },
}

function statusMeta(code: PipeStatusCode): { label: string; tagStatus: 'error' | 'warning' | 'success' | 'neutral' } {
  if (code === 'replace') return { label: 'Требуется замена', tagStatus: 'error' }
  if (code === 'turn') return { label: 'Требуется разворот', tagStatus: 'warning' }
  if (code === 'operate') return { label: 'Эксплуатация', tagStatus: 'success' }
  return { label: 'Нет данных', tagStatus: 'neutral' }
}

function statusRank(code: PipeStatusCode): number {
  if (code === 'replace') return 0
  if (code === 'turn') return 1
  if (code === 'operate') return 2
  return 3
}

function earliestDue(pipes: MockPipe[]): { dueDate: string; dueIso: string | null } {
  const dated = pipes.filter((p) => Boolean(p.due_date_iso)).sort((a, b) => (a.due_date_iso ?? '').localeCompare(b.due_date_iso ?? ''))
  if (dated.length === 0) return { dueDate: '—', dueIso: null }
  return { dueDate: dated[0].due_date, dueIso: dated[0].due_date_iso }
}

const SystemEmblemSvg: React.FC = () => (
  <svg width="24" height="24" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <circle cx="14" cy="14" r="10.5" stroke="rgba(255,255,255,0.45)" strokeWidth="2.4" />
    <path d="M14 3.5 A10.5 10.5 0 0 1 24.5 14" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
    <path d="M24.5 14 A10.5 10.5 0 0 1 14 24.5" stroke="#7dd3fc" strokeWidth="3" strokeLinecap="round" />
    <circle cx="14" cy="14" r="4.5" fill="rgba(255,255,255,0.18)" stroke="#ffffff" strokeWidth="1.8" />
    <circle cx="14" cy="14" r="1.8" fill="#ffffff" />
  </svg>
)

export const V2PrototypeApp: React.FC = () => {
  const [isDark, setIsDark] = useState(false)
  const [showDiff, setShowDiff] = useState(true)
  const [changesDrawerOpen, setChangesDrawerOpen] = useState(false)
  const [activeScreen, setActiveScreen] = useState<ScreenId>('matrix')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [menuNonce, setMenuNonce] = useState(0)

  const [pipes, setPipes] = useState<MockPipe[]>(INITIAL_PIPES)
  const [thresholds, setThresholds] = useState<ThresholdGroup[]>(INITIAL_THRESHOLDS)
  const [filter, setFilter] = useState<MatrixFilterKey>('all')
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null)
  const [selectedMonthAction, setSelectedMonthAction] = useState<'replace' | 'turn' | null>(null)
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(['pv:ПВ 1', 'ln:ПВ 1|Линия 1', 'pk:ПВ 1|Линия 1|ПК 0 (Стена ПНС)', 'pk:ПВ 1|Линия 1|ПК 1']),
  )
  const [passportPipeId, setPassportPipeId] = useState<number | null>(null)

  const matrixPipes = useMemo(() => {
    const tMap = new Map(thresholds.map((t) => [t.code, t]))
    return pipes
      .filter((p) => !p.is_bandage) // FR-043: bandages hidden in Matrix by default
      .map((p) => {
        const g = tMap.get(p.group_code) ?? thresholds[0]
        const isEmergency =
          p.projected_min_mm !== null && p.projected_min_mm <= g.emergency_thickness_mm
        return { ...p, is_emergency: isEmergency }
      })
  }, [pipes, thresholds])

  const forecastData = useMemo(() => buildForecast24m(matrixPipes), [matrixPipes])

  const handleSelectForecastMonth = (
    monthKey: string | null,
    action: 'replace' | 'turn' | null = null,
  ) => {
    setSelectedMonth(monthKey)
    setSelectedMonthAction(monthKey ? action : null)
    if (monthKey) {
      setFilter('all')
      const matching = matrixPipes.filter((p) =>
        pipeMatchesForecastMonth(p, monthKey, action ?? null),
      )
      setExpanded((prev) => {
        const next = new Set(prev)
        for (const p of matching) {
          next.add(`pv:${p.pipeline}`)
          next.add(`ln:${p.pipeline}|${p.line}`)
          next.add(`pk:${p.pipeline}|${p.line}|${p.picket}`)
        }
        return next
      })
    }
  }

  const kpi = useMemo(() => {
    const measurable = matrixPipes.filter((p) => p.is_measurable)
    const measured2026 = measurable.filter((p) => p.last_measured_at?.startsWith('2026-'))
    const horizons = Array.from(new Set(thresholds.map((t) => t.alert_horizon_months))).sort((a, b) => a - b)
    const horizonLabel =
      horizons.length === 1 ? `${horizons[0]} мес.` : `${horizons[0]}–${horizons[horizons.length - 1]} мес.`

    return {
      total: matrixPipes.length,
      replaceTotal: matrixPipes.filter((p) => p.status_code === 'replace').length,
      replaceEmergency: matrixPipes.filter((p) => p.status_code === 'replace' && p.is_emergency).length,
      turnTotal: matrixPipes.filter((p) => p.status_code === 'turn').length,
      operateTotal: matrixPipes.filter((p) => p.status_code === 'operate').length,
      operateReplaceX: matrixPipes.filter((p) => p.status_code === 'operate' && p.approaching_action === 'replace').length,
      operateTurnX: matrixPipes.filter((p) => p.status_code === 'operate' && p.approaching_action === 'turn').length,
      horizonLabel,
      errorDeviationTotal: matrixPipes.filter((p) => p.has_deviation).length,
      errorNegDynamics: matrixPipes.filter((p) => p.has_negative_dynamics).length,
      coverageMeasured: measured2026.length,
      coverageMeasurable: measurable.length,
      coveragePct: measurable.length > 0 ? Math.round((measured2026.length / measurable.length) * 100) : 0,
      hiddenBandages: pipes.filter((p) => p.is_bandage).length,
    }
  }, [matrixPipes, thresholds, pipes])

  const filteredPipes = useMemo(() => {
    const q = search.trim().toLowerCase()
    return matrixPipes.filter((p) => {
      if (filter === 'replace' && p.status_code !== 'replace') return false
      if (filter === 'turn' && p.status_code !== 'turn') return false
      if (filter === 'operate' && p.status_code !== 'operate') return false
      if (filter === 'error' && !p.has_deviation && !p.has_negative_dynamics) return false
      if (filter === 'coverage_missing' && (!p.is_measurable || p.last_measured_at?.startsWith('2026-'))) {
        return false
      }
      if (selectedMonth && !pipeMatchesForecastMonth(p, selectedMonth, selectedMonthAction)) {
        return false
      }
      if (q) {
        const hay = `${p.pipeline} ${p.line} ${p.picket} ${p.label} ${p.recommendation}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [matrixPipes, filter, selectedMonth, selectedMonthAction, search])

  const toggleExpand = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const flatRows = useMemo<FlatRow[]>(() => {
    const out: FlatRow[] = []
    const pvNames = Array.from(new Set(filteredPipes.map((p) => p.pipeline))).sort(naturalCollator.compare)

    for (const pv of pvNames) {
      const pvPipes = filteredPipes.filter((p) => p.pipeline === pv)
      const pvId = `pv:${pv}`
      const pvOpen = expanded.has(pvId)
      const pvWorst = [...pvPipes].sort((a, b) => statusRank(a.status_code) - statusRank(b.status_code))[0]
      const pvMins = pvPipes.map((p) => p.projected_min_mm).filter((v): v is number => v !== null)
      const pvRems = pvPipes.map((p) => p.remaining_months).filter((v): v is number => v !== null)
      out.push({
        id: pvId,
        level: 0,
        label: pv,
        subtitle: `Труб: ${pvPipes.length}`,
        status: pvWorst.status_code,
        minThickness: pvMins.length ? Math.min(...pvMins) : null,
        remainingMonths: pvRems.length ? Math.min(...pvRems) : null,
        dueDate: earliestDue(pvPipes).dueDate,
        replaceCount: pvPipes.filter((p) => p.status_code === 'replace').length,
        turnCount: pvPipes.filter((p) => p.status_code === 'turn').length,
        hasChildren: true,
        isExpanded: pvOpen,
      })
      if (!pvOpen) continue

      const lineNames = Array.from(new Set(pvPipes.map((p) => p.line))).sort(naturalCollator.compare)
      for (const ln of lineNames) {
        const lnPipes = pvPipes.filter((p) => p.line === ln)
        const lnId = `ln:${pv}|${ln}`
        const lnOpen = expanded.has(lnId)
        const lnWorst = [...lnPipes].sort((a, b) => statusRank(a.status_code) - statusRank(b.status_code))[0]
        const lnMins = lnPipes.map((p) => p.projected_min_mm).filter((v): v is number => v !== null)
        const lnRems = lnPipes.map((p) => p.remaining_months).filter((v): v is number => v !== null)
        out.push({
          id: lnId,
          level: 1,
          label: ln,
          subtitle: `Труб: ${lnPipes.length}`,
          status: lnWorst.status_code,
          minThickness: lnMins.length ? Math.min(...lnMins) : null,
          remainingMonths: lnRems.length ? Math.min(...lnRems) : null,
          dueDate: earliestDue(lnPipes).dueDate,
          replaceCount: lnPipes.filter((p) => p.status_code === 'replace').length,
          turnCount: lnPipes.filter((p) => p.status_code === 'turn').length,
          hasChildren: true,
          isExpanded: lnOpen,
        })
        if (!lnOpen) continue

        const pkNames = Array.from(new Set(lnPipes.map((p) => p.picket))).sort(naturalCollator.compare)
        for (const pk of pkNames) {
          const pkPipes = lnPipes
            .filter((p) => p.picket === pk)
            .sort((a, b) => naturalCollator.compare(a.label, b.label))
          const pkId = `pk:${pv}|${ln}|${pk}`
          const pkOpen = expanded.has(pkId)
          const pkWorst = [...pkPipes].sort((a, b) => statusRank(a.status_code) - statusRank(b.status_code))[0]
          const pkMins = pkPipes.map((p) => p.projected_min_mm).filter((v): v is number => v !== null)
          const pkRems = pkPipes.map((p) => p.remaining_months).filter((v): v is number => v !== null)
          out.push({
            id: pkId,
            level: 2,
            label: pk,
            subtitle: `Труб: ${pkPipes.length}`,
            status: pkWorst.status_code,
            minThickness: pkMins.length ? Math.min(...pkMins) : null,
            remainingMonths: pkRems.length ? Math.min(...pkRems) : null,
            dueDate: earliestDue(pkPipes).dueDate,
            replaceCount: pkPipes.filter((p) => p.status_code === 'replace').length,
            turnCount: pkPipes.filter((p) => p.status_code === 'turn').length,
            hasChildren: true,
            isExpanded: pkOpen,
          })
          if (!pkOpen) continue

          for (const pipe of pkPipes) {
            out.push({
              id: `pipe:${pipe.id}`,
              level: 3,
              label: `Труба ${pipe.label}`,
              subtitle: pipe.calc_mode_label,
              status: pipe.status_code,
              isEmergency: pipe.is_emergency,
              hasError: pipe.has_deviation,
              hasNegDyn: pipe.has_negative_dynamics,
              approaching: pipe.approaching_action,
              minThickness: pipe.projected_min_mm,
              remainingMonths: pipe.remaining_months,
              dueDate: pipe.due_date,
              replaceCount: pipe.status_code === 'replace' ? 1 : 0,
              turnCount: pipe.status_code === 'turn' ? 1 : 0,
              hasChildren: false,
              isExpanded: false,
              pipe,
            })
          }
        }
      }
    }
    return out
  }, [filteredPipes, expanded])

  const matrixCols: TableColProps<FlatRow>[] = [
    {
      name: 'label',
      title: 'Пульповод → Линия → Пикет → Труба (по номерам)',
      width: 295,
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
              <div className="toolbar-group" style={{ gap: 6, flexWrap: 'nowrap' }}>
                <Button
                  htmlType="button"
                  styleType="link"
                  size="s"
                  onClick={() => setPassportPipeId(row.pipe!.id)}
                >
                  {row.label}
                </Button>
                {showDiff && row.pipe.id === 101 ? (
                  <DiffPill
                    show={showDiff}
                    kind="changed"
                    label="Клик → Паспорт"
                    refCode="п. 3a"
                    was="Открытие паспорта было в столбце «Действия»."
                    now="Столбец «Действия» убран; клик по трубе открывает Паспорт."
                  />
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => toggleExpand(row.id)}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  textAlign: 'left',
                  color: 'inherit',
                  font: 'inherit',
                }}
              >
                <Typography styleType="body-2" weight="semibold">
                  {row.label}
                </Typography>
              </button>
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
            {row.isEmergency ? (
              <Tag.StatusTag status="error" variant="filled" size="s" closable={false}>
                Аварийная
              </Tag.StatusTag>
            ) : null}
            {row.hasNegDyn ? (
              <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
                Отриц. дин.
              </Tag.StatusTag>
            ) : row.hasError ? (
              <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
                Отклонение
              </Tag.StatusTag>
            ) : null}
            {row.approaching ? (
              <Tag.StatusTag status="warning" variant="outline" size="s" closable={false}>
                {row.approaching === 'replace' ? 'Замена ≤ X мес.' : 'Разворот ≤ X мес.'}
              </Tag.StatusTag>
            ) : null}
          </div>
        )
      },
    },
    {
      name: 'minThickness',
      title: `Мин. толщ. (${TODAY_RU})`,
      width: 130,
      render: (val) => (val !== null ? <b>{Number(val).toFixed(2)} мм</b> : '—'),
    },
    {
      name: 'remainingMonths',
      title: 'Остаток',
      width: 92,
      render: (val) => (val !== null ? `${String(val)} мес.` : '—'),
    },
    {
      name: 'dueDate',
      title: showDiff ? '★ Срок ТОиР (ММ.ГГГГ)' : 'Срок ТОиР',
      width: 155,
      render: (val, row) => (
        <span
          style={
            showDiff && row.level < 3
              ? {
                  padding: '2px 6px',
                  borderRadius: 6,
                  border: '1px dashed #7c3aed',
                  background: 'rgba(124, 58, 237, 0.08)',
                  fontWeight: 600,
                }
              : { fontWeight: row.level < 3 ? 600 : 500 }
          }
        >
          {String(val)}
        </span>
      ),
    },
    {
      name: 'replaceCount',
      title: 'Зам. / Разв.',
      width: 98,
      render: (_, row) => (
        <Typography styleType="caption-1">
          <b>{row.replaceCount}</b> / <b>{row.turnCount}</b>
        </Typography>
      ),
    },
  ]

  const navigate = (next: ScreenId) => {
    setActiveScreen(next)
    setMenuNonce((n) => n + 1)
    setMobileMenuOpen(false)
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
      }}
    >
      {iconEl}
    </span>
  )

  const sideMenuData: SideMenuGroup[] = [
    {
      key: 'main',
      label: 'Мониторинг',
      items: [
        {
          key: 'matrix',
          title: 'Матрица состояния',
          description: showDiff ? '● 9 изменений v2' : 'ПВ → Линия → Пикет → Труба',
          icon: wrapMenuIcon('matrix', 'Матрица состояния', <ChartSquareBarIconM />),
        },
        {
          key: 'upload',
          title: 'Загрузка Excel',
          description: showDiff ? '● 4 изменения v2' : 'Импорт и шаблон',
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
          description: showDiff ? '● бандажи + нумерация' : '4 уровня иерархии',
          icon: wrapMenuIcon('ref-equipment', 'Оборудование', <PipesIconM />),
        },
        {
          key: 'ref-wear',
          title: 'Износ и профили',
          description: showDiff ? '● 2 крупных изменения' : 'По ПВ и секторам',
          icon: wrapMenuIcon('ref-wear', 'Износ и профили', <ChartRiseIconM />),
        },
        {
          key: 'ref-thresholds',
          title: 'Толщины и уровни',
          description: showDiff ? '● аварийный порог' : 'Пороги К-1..К-3',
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
          description: 'Без изменений',
          icon: wrapMenuIcon('roles', 'Роли и доступ', <LockerIconM />),
        },
      ],
    },
  ]

  const passportPipe = matrixPipes.find((p) => p.id === passportPipeId) ?? null
  const passportThreshold =
    thresholds.find((t) => t.code === passportPipe?.group_code) ?? thresholds[0]

  return (
    <ThemeProvider theme={DEFAULT_THEME} dark={isDark}>
      <div className={`app-root${isDark ? ' app-root--dark' : ''}`}>
        <div className="app-shell-with-sidebar">
          <div className="sidebar-rail">
            <div className={`sidebar-brand${sidebarCollapsed ? ' sidebar-brand--collapsed' : ''}`}>
              <div className="sidebar-brand__logo">
                <SystemEmblemSvg />
              </div>
              {!sidebarCollapsed ? (
                <div className="sidebar-brand__text">
                  <span className="sidebar-brand__title">Пульповоды</span>
                  <span className="sidebar-brand__subtitle">Макет v2 (002-feedback)</span>
                </div>
              ) : null}
            </div>
            <div className="sidebar-menu-body">
              <SideMenu
                key={menuNonce}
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

          <div className="app-main-col">
            <div className="nav-bar-wrap">
              <div className="desktop-topbar">
                <NavigationBar
                  items={[{ title: 'Пульповоды v2' }, { title: SCREEN_META[activeScreen].breadcrumb }]}
                  title={SCREEN_META[activeScreen].title}
                  rightContent={
                    <div className="toolbar-group" style={{ flexWrap: 'nowrap', gap: 12 }}>
                      <div className="toolbar-group" style={{ gap: 6, flexWrap: 'nowrap' }}>
                        <Typography styleType="caption-1" weight="semibold">
                          Подсветка изменений v1→v2
                        </Typography>
                        <Switch checked={showDiff} onChange={(e) => setShowDiff(e.target.checked)} />
                      </div>
                      <Button
                        htmlType="button"
                        styleType="secondary"
                        size="s"
                        onClick={() => setChangesDrawerOpen(true)}
                      >
                        Все изменения ({CHANGES_CATALOG.length})
                      </Button>
                      <Button
                        htmlType="button"
                        styleType="secondary"
                        size="s"
                        beforeContent={isDark ? <LightIconM /> : <DarkIconM />}
                        onClick={() => setIsDark((d) => !d)}
                      >
                        {isDark ? 'Светлая' : 'Тёмная'}
                      </Button>
                      <Tooltip
                        placement="bottom-left"
                        autoPosition
                        appendToBody
                        title="Иванов Алексей Сергеевич"
                        content="Роль: Администратор · Интерактивный макет 002-customer-feedback-v1"
                      >
                        <span style={{ display: 'inline-flex', cursor: 'pointer' }}>
                          <Avatar size="m" alt="Иванов Алексей Сергеевич" status="success" />
                        </span>
                      </Tooltip>
                    </div>
                  }
                />
              </div>

              <div className="mobile-topbar">
                <div className="toolbar-row">
                  <Button
                    htmlType="button"
                    styleType="secondary"
                    size="s"
                    beforeContent={<MenuListIconM />}
                    onClick={() => setMobileMenuOpen(true)}
                  >
                    Меню
                  </Button>
                  <div className="toolbar-group" style={{ gap: 6 }}>
                    <Typography styleType="caption-2">v1→v2</Typography>
                    <Switch checked={showDiff} onChange={(e) => setShowDiff(e.target.checked)} />
                    <Button
                      htmlType="button"
                      styleType="secondary"
                      size="s"
                      onClick={() => setChangesDrawerOpen(true)}
                    >
                      Список ({CHANGES_CATALOG.length})
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            <main className="app-content">
              {showDiff ? (
                <div className="diff-banner">
                  <div className="toolbar-group" style={{ gap: 8 }}>
                    <Typography styleType="body-2" weight="semibold">
                      Режим подсветки изменений v1 → v2 включён:
                    </Typography>
                    <span className="diff-pill diff-pill--added">Новое в v2</span>
                    <span className="diff-pill diff-pill--changed">Изменено относительно v1</span>
                    <span className="diff-pill diff-pill--removed">Удалено из v1</span>
                  </div>
                  <Typography styleType="caption-1">
                    Наведите на любой цветной бейдж, чтобы увидеть «Было → Стало», или выключите тумблер в шапке для чистого вида.
                  </Typography>
                </div>
              ) : null}

              {activeScreen === 'matrix' ? (
                <div className="field-stack" style={{ gap: 16 }}>
                  {/* 5 REDESIGNED KPI CARDS */}
                  <div className="field-stack" style={{ gap: 8 }}>
                    <section className="kpi-grid-5" aria-label="Сводка состояния пульповодов">
                      {/* 1a. Требуется замена */}
                      <DiffBox
                        show={showDiff}
                        kind="changed"
                        badgeLabel="+ Аварийные"
                        refCode="п. 1a"
                        was="Показывалось только общее число труб на замену."
                        now="Добавлен подсчёт труб в аварийном состоянии (порог задаётся в «Толщины и уровни» для К-1..К-3)."
                        style={{ height: '100%' }}
                      >
                        <button
                          type="button"
                          className={`kpi-card kpi-card--danger${filter === 'replace' ? ' kpi-card--selected' : ''}`}
                          onClick={() => setFilter(filter === 'replace' ? 'all' : 'replace')}
                        >
                          <div className="kpi-card__top">
                            <span className="kpi-card__label">Требуется замена</span>
                            <span className="kpi-card__icon kpi-card__icon--danger">
                              <AlertIconM />
                            </span>
                          </div>
                          <div className="kpi-card__value-row">
                            <span className="kpi-card__value kpi-card__value--danger">{kpi.replaceTotal}</span>
                            <Typography styleType="caption-2">труб всего</Typography>
                          </div>
                          <div className="kpi-card__sublist">
                            <div className="kpi-card__subrow">
                              <span>В аварийном состоянии:</span>
                              <b style={{ color: '#dc2626' }}>{kpi.replaceEmergency} шт.</b>
                            </div>
                          </div>
                        </button>
                      </DiffBox>

                      {/* 1b. Требуется разворот */}
                      <button
                        type="button"
                        className={`kpi-card kpi-card--warning${filter === 'turn' ? ' kpi-card--selected' : ''}`}
                        onClick={() => setFilter(filter === 'turn' ? 'all' : 'turn')}
                      >
                        <div className="kpi-card__top">
                          <span className="kpi-card__label">Требуется разворот</span>
                          <span className="kpi-card__icon kpi-card__icon--warning">
                            <ArrowLeftRightIconM />
                          </span>
                        </div>
                        <div className="kpi-card__value-row">
                          <span className="kpi-card__value kpi-card__value--warning">{kpi.turnTotal}</span>
                          <Typography styleType="caption-2">труб всего</Typography>
                        </div>
                        <div className="kpi-card__sublist">
                          <div className="kpi-card__subrow">
                            <span>Первичный разворот на 180°</span>
                          </div>
                        </div>
                      </button>

                      {/* 1c. Эксплуатация */}
                      <DiffBox
                        show={showDiff}
                        kind="changed"
                        badgeLabel="Эксплуатация + X мес."
                        refCode="п. 1c"
                        was="Была карточка «Приближается ≤ 6 мес.» без общего числа эксплуатации и без разбивки на замену/разворот."
                        now="Общее число труб в эксплуатации + разбивка на замену и разворот в горизонте N (сейчас 6 мес.)."
                        style={{ height: '100%' }}
                      >
                        <button
                          type="button"
                          className={`kpi-card kpi-card--success${filter === 'operate' ? ' kpi-card--selected' : ''}`}
                          onClick={() => setFilter(filter === 'operate' ? 'all' : 'operate')}
                        >
                          <div className="kpi-card__top">
                            <span className="kpi-card__label">Эксплуатация</span>
                            <span className="kpi-card__icon kpi-card__icon--success">
                              <CheckIconM />
                            </span>
                          </div>
                          <div className="kpi-card__value-row">
                            <span className="kpi-card__value kpi-card__value--success">{kpi.operateTotal}</span>
                            <Typography styleType="caption-2">труб всего</Typography>
                          </div>
                          <div className="kpi-card__sublist">
                            <div className="kpi-card__subrow">
                              <span>Замена в ближайшие {kpi.horizonLabel}:</span>
                              <b>{kpi.operateReplaceX}</b>
                            </div>
                            <div className="kpi-card__subrow">
                              <span>Разворот в ближайшие {kpi.horizonLabel}:</span>
                              <b>{kpi.operateTurnX}</b>
                            </div>
                          </div>
                        </button>
                      </DiffBox>

                      {/* 1d. Вероятность ошибки замеров */}
                      <DiffBox
                        show={showDiff}
                        kind="changed"
                        badgeLabel="+ Отриц. динамика"
                        refCode="п. 1d"
                        was="Карточка «Отклонения от прогноза» показывала только отклонение по порогам мм/%."
                        now="Переименована в «Вероятность ошибки замеров» + отдельный счётчик труб с отрицательной динамикой (последний замер > предыдущего)."
                        style={{ height: '100%' }}
                      >
                        <button
                          type="button"
                          className={`kpi-card kpi-card--info${filter === 'error' ? ' kpi-card--selected' : ''}`}
                          onClick={() => setFilter(filter === 'error' ? 'all' : 'error')}
                        >
                          <div className="kpi-card__top">
                            <span className="kpi-card__label">Вероятность ошибки замеров</span>
                            <span className="kpi-card__icon kpi-card__icon--info">
                              <WarningIconM />
                            </span>
                          </div>
                          <div className="kpi-card__value-row">
                            <span className="kpi-card__value kpi-card__value--info">{kpi.errorDeviationTotal}</span>
                            <Typography styleType="caption-2">по порогам мм/%</Typography>
                          </div>
                          <div className="kpi-card__sublist">
                            <div className="kpi-card__subrow">
                              <span>Отрицательная динамика (↑):</span>
                              <b style={{ color: '#7c3aed' }}>{kpi.errorNegDynamics} шт.</b>
                            </div>
                          </div>
                        </button>
                      </DiffBox>

                      {/* 1e. Замеры в текущем году */}
                      <DiffBox
                        show={showDiff}
                        kind="added"
                        badgeLabel="Новая карточка"
                        refCode="п. 1e–1f"
                        was="Была карточка «По истории замеров»; охват замерами текущего года не показывался."
                        now="Процент и «X из Y» по измеряемым трубам (без неизмеряемых и бандажей); клик показывает неохваченные трубы."
                        style={{ height: '100%' }}
                      >
                        <button
                          type="button"
                          className={`kpi-card kpi-card--accent${filter === 'coverage_missing' ? ' kpi-card--selected' : ''}`}
                          onClick={() => setFilter(filter === 'coverage_missing' ? 'all' : 'coverage_missing')}
                        >
                          <div className="kpi-card__top">
                            <span className="kpi-card__label">Замеры в текущем году</span>
                            <span className="kpi-card__icon kpi-card__icon--accent">
                              <ChartSquareBarIconM />
                            </span>
                          </div>
                          <div className="kpi-card__value-row">
                            <span className="kpi-card__value kpi-card__value--accent">{kpi.coveragePct}%</span>
                            <Typography styleType="caption-2">
                              {kpi.coverageMeasured} из {kpi.coverageMeasurable}
                            </Typography>
                          </div>
                          <div className="kpi-card__sublist">
                            <div className="kpi-card__subrow">
                              <span>Только измеряемые (без бандажей)</span>
                            </div>
                          </div>
                        </button>
                      </DiffBox>
                    </section>

                    {showDiff ? (
                      <div className="toolbar-group" style={{ justifyContent: 'flex-end' }}>
                        <DiffPill
                          show={showDiff}
                          kind="removed"
                          label="Удалена плашка «По истории замеров»"
                          refCode="п. 1f"
                          was="В v1 5-й карточкой и вкладкой была «По истории замеров»."
                          now="Убрана по замечанию заказчика и заменена на «Замеры в текущем году»."
                        />
                      </div>
                    ) : null}
                  </div>

                  {/* 2. 24-MONTH GROUPED BAR CHART */}
                  <DiffBox
                    show={showDiff}
                    kind="added"
                    badgeLabel="Интерактивный график 24 мес. (сворачиваемый)"
                    refCode="п. 2"
                    was="Диаграмма прогноза отсутствовала в v1."
                    now="Сворачиваемый блок; нативная типографика UI; hover-детализация и интерактивная легенда; клик по месяцу фильтрует таблицу ниже."
                  >
                    <ForecastChart24m
                      data={forecastData}
                      selectedMonth={selectedMonth}
                      selectedAction={selectedMonthAction}
                      onSelectMonth={handleSelectForecastMonth}
                    />
                  </DiffBox>

                  {/* 3. SIMPLIFIED MATRIX TABLE */}
                  <section className="surface-panel surface-panel--flush">
                    <div className="status-tabs">
                      <div className="status-tabs__scroll">
                        <Tabs
                          activeKey={filter}
                          onChange={(k) => setFilter(String(k) as MatrixFilterKey)}
                          size="s"
                          items={
                            [
                              { key: 'all', label: `Все (${kpi.total})` },
                              { key: 'replace', label: `Замена (${kpi.replaceTotal})` },
                              { key: 'turn', label: `Разворот (${kpi.turnTotal})` },
                              { key: 'operate', label: `Эксплуатация (${kpi.operateTotal})` },
                              { key: 'error', label: `Ошибка замеров (${kpi.errorDeviationTotal})` },
                              {
                                key: 'coverage_missing',
                                label: `Без замера в 2026 (${kpi.coverageMeasurable - kpi.coverageMeasured})`,
                              },
                            ] satisfies TabItem[]
                          }
                        />
                      </div>
                    </div>

                    <div style={{ padding: 16 }} className="field-stack">
                      <div className="toolbar-row">
                        <div className="toolbar-group" style={{ gap: 10 }}>
                          <div style={{ width: 295, maxWidth: '100%' }}>
                            <InputSearch
                              size="m"
                              value={search}
                              placeholder="Поиск ПВ, пикета, трубы..."
                              onChange={(e) => setSearch(e.target.value)}
                            />
                          </div>
                          <DiffPill
                            show={showDiff}
                            kind="removed"
                            label="Сортировка по критичности"
                            refCode="п. 3d"
                            was="Был селектор сортировки по критичности; ПВ 10 шёл перед ПВ 2."
                            now="Убрано: всегда естественный числовой порядок (ПВ 1 → ПВ 2 → ПВ 10; 1,0,1 → 1,0,2 → 1,0,10)."
                          />
                          <DiffPill
                            show={showDiff}
                            kind="changed"
                            label={`Бандажи (${kpi.hiddenBandages}) скрыты`}
                            refCode="п. 5b"
                            was="Бандажи отображались в матрице и схлопывались в 1 на пикет."
                            now="Сохраняются как «Бандаж №1, №2…» в «Оборудовании» и скрыты в Матрице."
                          />
                        </div>

                        <div className="toolbar-group">
                          <DiffPill
                            show={showDiff}
                            kind="removed"
                            label="Кнопка «Добавить объект»"
                            refCode="п. 3c"
                            was="На экране Матрицы была кнопка «+ Добавить объект»."
                            now="Удалена из Матрицы — создание объектов доступно только в «Оборудовании»."
                          />
                          <DiffPill
                            show={showDiff}
                            kind="removed"
                            label="Столбец «Действия»"
                            refCode="п. 3a"
                            was="Справа был столбец «Действия» (Паспорт / Карандаш / Раскрыть)."
                            now="Столбец удалён; раскрытие в 1-й колонке, труба кликабельна."
                          />
                        </div>
                      </div>

                      {selectedMonth ? (
                        <InlineMessage
                          status="info"
                          type="colorful"
                          closable
                          onClose={() => handleSelectForecastMonth(null)}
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
                              (найдено труб: {filteredPipes.length}).{' '}
                              {selectedMonth === '2026-12'
                                ? 'Первый месяц включает также просроченные объекты со сроком ТОиР ранее декабря 2026.'
                                : 'Показаны трубы, плановый срок ТОиР которых попадает в выбранный месяц.'}
                            </span>
                          }
                          afterContent={
                            <Button
                              htmlType="button"
                              styleType="text"
                              size="s"
                              style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                              onClick={() => handleSelectForecastMonth(null)}
                            >
                              Сбросить месяц
                            </Button>
                          }
                        />
                      ) : null}

                      {flatRows.length === 0 ? (
                        <EmptyContent
                          title="По выбранным условиям трубы не найдены"
                          description="Сбросьте фильтр или уточните поисковый запрос."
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
                          <Table<FlatRow>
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
                </div>
              ) : null}

              {activeScreen === 'upload' ? <ExcelUploadView showDiff={showDiff} isDark={isDark} /> : null}
              {activeScreen === 'ref-thresholds' ? (
                <ThresholdsView thresholds={thresholds} onChange={setThresholds} showDiff={showDiff} />
              ) : null}
              {activeScreen === 'ref-wear' ? <WearProfilesView showDiff={showDiff} /> : null}
              {activeScreen === 'ref-equipment' ? (
                <EquipmentView pipes={pipes} showDiff={showDiff} />
              ) : null}
              {activeScreen === 'roles' ? (
                <div className="surface-panel field-stack" style={{ gap: 10 }}>
                  <Typography styleType="title-3" weight="bold">
                    Роли и доступ
                  </Typography>
                  <InlineMessage
                    status="info"
                    type="default"
                    closable={false}
                    text="Этот раздел не затрагивался замечаниями раунда 1 (15–24.12.2026) и сохраняется в том же виде, что в базовом MVP."
                  />
                </div>
              ) : null}
            </main>
          </div>
        </div>

        {/* PIPE PASSPORT DRAWER */}
        <PipePassportDrawer
          pipe={passportPipe}
          thresholds={passportThreshold}
          showDiff={showDiff}
          onClose={() => setPassportPipeId(null)}
          onSaveAttributes={(updated) => {
            setPipes((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
          }}
        />

        {/* CHANGES CATALOG DRAWER */}
        <Drawer
          open={changesDrawerOpen}
          onClose={() => setChangesDrawerOpen(false)}
          placement="right"
          width={560}
          title={`Все изменения v1 → v2 (${CHANGES_CATALOG.length})`}
        >
          <div className="field-stack" style={{ gap: 10 }}>
            <Typography styleType="caption-1">
              Нажмите «Показать экран» на любом пункте, чтобы перейти прямо к изменённому разделу макета.
            </Typography>
            {CHANGES_CATALOG.map((item) => (
              <div key={item.id} className="change-list-item">
                <div className="toolbar-row">
                  <div className="toolbar-group" style={{ gap: 6 }}>
                    <span className={`diff-pill diff-pill--${item.kind}`}>
                      {item.kind === 'added' ? 'Новое' : item.kind === 'changed' ? 'Изменено' : 'Удалено'} · {item.ref}
                    </span>
                    <Typography styleType="caption-2">{item.screenLabel}</Typography>
                  </div>
                  <Button
                    htmlType="button"
                    styleType="link"
                    size="xs"
                    onClick={() => {
                      navigate(item.screen)
                      if (item.id === 'FB-12' || item.id === 'FB-14') {
                        setPassportPipeId(101)
                      }
                      setChangesDrawerOpen(false)
                    }}
                  >
                    Показать →
                  </Button>
                </div>
                <Typography styleType="body-2" weight="semibold">
                  {item.title}
                </Typography>
                <Typography styleType="caption-1">
                  <b>Было (v1):</b> {item.was}
                </Typography>
                <Typography styleType="caption-1">
                  <b>Стало (v2):</b> {item.now}
                </Typography>
              </div>
            ))}
          </div>
        </Drawer>

        {/* MOBILE NAV DRAWER */}
        <Drawer
          open={mobileMenuOpen}
          onClose={() => setMobileMenuOpen(false)}
          placement="left"
          width={290}
          title="Навигация · Пульповоды v2"
        >
          <div className="field-stack" style={{ gap: 8 }}>
            {(Object.keys(SCREEN_META) as ScreenId[]).map((id) => (
              <Button
                key={id}
                htmlType="button"
                styleType={activeScreen === id ? 'primary' : 'secondary'}
                size="m"
                width="100%"
                onClick={() => navigate(id)}
              >
                {SCREEN_META[id].breadcrumb}
              </Button>
            ))}
          </div>
        </Drawer>
      </div>
    </ThemeProvider>
  )
}
