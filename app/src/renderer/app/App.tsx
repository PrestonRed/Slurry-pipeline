import React, { useCallback, useEffect, useState } from 'react'
import {
  Avatar,
  Button,
  DEFAULT_THEME,
  Drawer,
  InlineMessage,
  NavigationBar,
  SideMenu,
  ThemeProvider,
  Tooltip,
  Typography,
} from 'svs-react-ui'
import type { SideMenuGroup } from 'svs-react-ui'
import {
  ChartRiseIconM,
  ChartSquareBarIconM,
  CogwheelIconM,
  DarkIconM,
  LightIconM,
  LockerIconM,
  MenuListIconM,
  PipesIconM,
  UploadIconM,
} from 'svs-react-ui/icons'
import { USER_ROLE, type AuthStateDto } from '@domain/types'
import { EquipmentPage } from '@/pages/equipment/EquipmentPage'
import { ExcelUploadPage } from '@/pages/excel-upload/ExcelUploadPage'
import { MatrixPage } from '@/pages/matrix/MatrixPage'
import { RolesPage } from '@/pages/roles/RolesPage'
import { ThresholdsPage } from '@/pages/thresholds/ThresholdsPage'
import { WearProfilesPage } from '@/pages/wear-profiles/WearProfilesPage'
import { slurryClient } from '@/shared/api/slurryClient'
import { roleLabelRu } from '@/shared/lib/format'

type ScreenId = 'matrix' | 'upload' | 'ref-equipment' | 'ref-wear' | 'ref-thresholds' | 'roles'

const SCREEN_META: Record<ScreenId, { breadcrumb: string; title: string }> = {
  matrix: { breadcrumb: 'Матрица состояния', title: 'Матрица состояния пульповодов' },
  upload: { breadcrumb: 'Загрузка Excel', title: 'Загрузка замеров Excel' },
  'ref-equipment': { breadcrumb: 'Оборудование', title: 'Справочник оборудования' },
  'ref-wear': { breadcrumb: 'Износ и профили', title: 'Износ и профили' },
  'ref-thresholds': { breadcrumb: 'Толщины и уровни', title: 'Толщины и уровни' },
  roles: { breadcrumb: 'Роли и доступ', title: 'Роли и доступ' },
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

export const App: React.FC = () => {
  const [isDark, setIsDark] = useState(false)
  const [activeScreen, setActiveScreen] = useState<ScreenId>('matrix')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [menuSyncNonce, setMenuSyncNonce] = useState(0)

  const [authState, setAuthState] = useState<AuthStateDto | null>(null)
  const [bootError, setBootError] = useState('')

  const loadAuth = useCallback(async () => {
    try {
      const state = await slurryClient.getAuthState()
      setAuthState(state)
      setBootError('')
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Ошибка инициализации базы данных.')
    }
  }, [])

  useEffect(() => {
    void loadAuth()
  }, [loadAuth])

  const currentUser = authState?.current_user ?? {
    id: 0,
    login: 'local_admin',
    full_name: 'Иванов Алексей Сергеевич',
    role: USER_ROLE.ADMIN,
    account_type: 'local' as const,
    is_active: true,
    is_current: true,
  }

  const canEdit = currentUser.role !== USER_ROLE.VIEWER
  const screenInfo = SCREEN_META[activeScreen]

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

  const navigateProgrammatically = (next: ScreenId) => {
    setActiveScreen(next)
    setMenuSyncNonce((n) => n + 1)
    setMobileMenuOpen(false)
  }

  return (
    <ThemeProvider theme={DEFAULT_THEME} dark={isDark}>
      <div className={`app-root${isDark ? ' app-root--dark' : ''}`}>
        <div className="app-shell-with-sidebar">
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
                        title={currentUser.full_name}
                        content={
                          <div className="field-stack" style={{ gap: 2 }}>
                            <span>Учётная запись: {currentUser.login}</span>
                            <span>Роль: {roleLabelRu(currentUser.role)}</span>
                            <span>Портативный режим · Активная сессия</span>
                          </div>
                        }
                      >
                        <span
                          style={{ display: 'inline-flex', cursor: 'pointer' }}
                          aria-label={`Пользователь: ${currentUser.full_name}`}
                        >
                          <Avatar size="m" alt={currentUser.full_name} status="success" />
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
                      aria-label={isDark ? 'Светлая тема' : 'Тёмная тема'}
                      beforeContent={isDark ? <LightIconM /> : <DarkIconM />}
                      onClick={() => setIsDark((d) => !d)}
                    />
                    <Tooltip
                      placement="bottom-left"
                      autoPosition
                      appendToBody
                      mouseEnterDelay={0.15}
                      mouseLeaveDelay={0.1}
                      title={currentUser.full_name}
                      content={`${currentUser.login} · ${roleLabelRu(currentUser.role)}`}
                    >
                      <span style={{ display: 'inline-flex', cursor: 'pointer' }}>
                        <Avatar size="s" alt={currentUser.full_name} status="success" />
                      </span>
                    </Tooltip>
                  </div>
                </div>
              </div>
            </div>

            <main className="app-content">
              {bootError ? (
                <InlineMessage status="error" type="colorful" closable={false} text={bootError} />
              ) : null}

              {activeScreen === 'matrix' ? <MatrixPage canEdit={canEdit} isDark={isDark} /> : null}
              {activeScreen === 'upload' ? <ExcelUploadPage canEdit={canEdit} isDark={isDark} /> : null}
              {activeScreen === 'ref-equipment' ? <EquipmentPage canEdit={canEdit} /> : null}
              {activeScreen === 'ref-wear' ? <WearProfilesPage canEdit={canEdit} /> : null}
              {activeScreen === 'ref-thresholds' ? <ThresholdsPage canEdit={canEdit} /> : null}
              {activeScreen === 'roles' && authState ? (
                <RolesPage authState={authState} onRefreshAuth={loadAuth} />
              ) : null}
            </main>
          </div>
        </div>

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
      </div>
    </ThemeProvider>
  )
}
