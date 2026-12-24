import React, { useMemo, useState } from 'react'
import {
  Badge,
  Breadcrumbs,
  Button,
  DefaultThemeProvider,
  Divider,
  InlineMessage,
  InputNumber,
  NavigationBar,
  ProgressBar,
  Steps,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
  Upload,
} from 'svs-react-ui'
import type { TabItem, TableColProps } from 'svs-react-ui'
import {
  INITIAL_PIPES,
  PIPE_STATUS,
  recalculatePipe,
  statusMeta,
  type PipeRecord,
} from '../data/mockPipes'
import { PolarSectionSvg } from '../components/PolarSectionSvg'
import { EditPointModal } from '../components/SharedModals'

interface UploadLogRow {
  id: string
  at: string
  file: string
  user: string
  status: string
  stats: string
  overwritten: string
}

interface RoleRow {
  id: string
  account: string
  kind: string
  role: string
  state: string
}

const UPLOAD_HISTORY: UploadLogRow[] = [
  {
    id: 'u1',
    at: '10.12.2026 14:20',
    file: 'Замеры_УХХ_2025.xlsx',
    user: 'Иванов П.С.',
    status: 'partial',
    stats: '9 874 загружено / 12 пропущено (ПВ 12 пустой)',
    overwritten: '1 (1,0,2 · Т.2)',
  },
  {
    id: 'u2',
    at: '10.12.2026 14:05',
    file: 'Замеры_УХХ_2024.xlsx (миграция)',
    user: 'Иванов П.С.',
    status: 'ok',
    stats: '9 610 загружено / 0 пропущено',
    overwritten: '0',
  },
]

const ROLE_ROWS: RoleRow[] = [
  { id: 'r1', account: 'CORP\\UHH_Pipeline_Admins', kind: 'Группа AD', role: 'Администратор', state: 'Активна' },
  { id: 'r2', account: 'CORP\\UHH_Pipeline_Editors', kind: 'Группа AD', role: 'Редактор', state: 'Активна' },
  { id: 'r3', account: 'CORP\\UHH_Pipeline_Viewers', kind: 'Группа AD', role: 'Просмотр', state: 'Активна' },
  { id: 'r4', account: 'breakglass-admin', kind: 'Локальная (резерв)', role: 'Администратор', state: 'Активна при сбое AD' },
  { id: 'r5', account: 'contractor-diag-01', kind: 'Локальная (подрядчик)', role: 'Редактор (лимит)', state: 'Активна' },
]

export const Variant5WorkspaceHub: React.FC = () => {
  const [pipes, setPipes] = useState<PipeRecord[]>(INITIAL_PIPES)
  const [activeTab, setActiveTab] = useState('matrix')
  const [fullPassportId, setFullPassportId] = useState<string | null>(null)
  const [editPointIdx, setEditPointIdx] = useState<number | null>(null)
  const [uploadStep, setUploadStep] = useState(2)

  // Dictionary interactive state (CR-2, CR-5, CR-6, FR-5)
  const [histEnabled, setHistEnabled] = useState(true)
  const [histYears, setHistYears] = useState(3)
  const [devMm, setDevMm] = useState(1.5)
  const [kTop, setKTop] = useState(0)
  const [kSide, setKSide] = useState(1.5)
  const [kCorner, setKCorner] = useState(1.4)
  const [tReplace, setTReplace] = useState(5)
  const [tTurn, setTTurn] = useState(6)

  const pilotPipes = useMemo(() => pipes.filter((p) => p.pilot), [pipes])
  const fullPipe = useMemo(
    () => pipes.find((p) => p.id === fullPassportId) ?? null,
    [pipes, fullPassportId],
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

  const moduleTabs: TabItem[] = [
    { key: 'matrix', label: '1. Матрица состояния' },
    { key: 'upload', label: '2. Загрузка Excel' },
    { key: 'dicts', label: '3. Справочники износа' },
    { key: 'access', label: '4. Роли и доступ' },
  ]

  const matrixCols: TableColProps<PipeRecord>[] = useMemo(
    () => [
      { name: 'picket', title: 'Пикет', width: 160 },
      {
        name: 'label',
        title: 'Труба',
        width: 145,
        render: (_v, row) => `${row.label} (${row.group})`,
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
      { name: 'calcMode', title: 'Режим CR-6', width: 200 },
      {
        name: 'deviationText',
        title: 'Предупреждения',
        render: (_v, row) =>
          row.deviationText ? (
            <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
              {row.deviationText}
            </Tag.StatusTag>
          ) : (
            '—'
          ),
      },
    ],
    [],
  )

  const uploadCols: TableColProps<UploadLogRow>[] = [
    { name: 'at', title: 'Дата', width: 150 },
    { name: 'file', title: 'Файл', width: 230 },
    { name: 'user', title: 'Пользователь', width: 130 },
    {
      name: 'status',
      title: 'Статус',
      width: 100,
      render: (v) => (
        <Tag.StatusTag status={v === 'ok' ? 'success' : 'warning'} variant="outline" size="s" closable={false}>
          {String(v)}
        </Tag.StatusTag>
      ),
    },
    { name: 'stats', title: 'Итог загрузки' },
    { name: 'overwritten', title: 'Правки CR-3', width: 130 },
  ]

  const roleCols: TableColProps<RoleRow>[] = [
    { name: 'account', title: 'Группа AD / Локальный аккаунт', width: 260 },
    { name: 'kind', title: 'Тип', width: 180 },
    {
      name: 'role',
      title: 'Роль в системе',
      width: 170,
      render: (v) => (
        <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
          {String(v)}
        </Tag.StatusTag>
      ),
    },
    { name: 'state', title: 'Статус' },
  ]

  const thresholdInvalid = tTurn < tReplace

  return (
    <DefaultThemeProvider>
      <div className="app-root">
        <div className="nav-bar-wrap">
          <div className="app-content--centered">
            <NavigationBar
              items={[
                { title: 'Пульпопроводы', path: 'index.html' },
                { title: 'Вариант 5 · Рабочий стол ТОиР' },
              ]}
              caption="Модульный рабочий стол на Tabs всех 4 контуров MVP · svs-react-ui@13.5.0"
              title="Контроль износа пульпопроводов"
              rightContent={
                <div className="toolbar-group">
                  <Tag.StatusTag status="edited" variant="outline" size="m" closable={false}>
                    Иванов П.С. · Администратор
                  </Tag.StatusTag>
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
        </div>

        <div className="status-tabs" style={{ background: 'var(--theme-background-primary, #fff)' }}>
          <div className="status-tabs__scroll app-content--centered">
            <Tabs
              activeKey={activeTab}
              className="status-tabs__control"
              items={moduleTabs}
              size="m"
              onChange={(key) => {
                setActiveTab(key)
                setFullPassportId(null)
              }}
            />
          </div>
        </div>

        <main className="app-content app-content--centered">
          {activeTab === 'matrix' ? (
            fullPipe ? (
              <section className="surface-panel field-stack" style={{ gap: 14 }}>
                <div className="toolbar-row">
                  <div className="toolbar-group">
                    <Button
                      htmlType="button"
                      styleType="secondary"
                      size="s"
                      onClick={() => setFullPassportId(null)}
                    >
                      ← Назад к матрице
                    </Button>
                    <Breadcrumbs
                      items={[
                        { title: fullPipe.pv },
                        { title: fullPipe.line },
                        { title: fullPipe.picket },
                        { title: fullPipe.label },
                      ]}
                    />
                  </div>
                  <Tag.StatusTag status={statusMeta(fullPipe.status).tagStatus} variant="fill" size="m" closable={false}>
                    {statusMeta(fullPipe.status).label}
                  </Tag.StatusTag>
                </div>

                <Typography styleType="title-2" weight="bold">
                  Паспорт трубы {fullPipe.label} ({fullPipe.group})
                </Typography>

                <InlineMessage
                  status="info"
                  type="colorful"
                  closable={false}
                  text={`Режим расчёта: ${fullPipe.calcMode} · Скорость: ${fullPipe.rateText}${fullPipe.calcNote ? ` · ${fullPipe.calcNote}` : ''}`}
                />

                {fullPipe.deviationText ? (
                  <InlineMessage
                    status="error"
                    type="colorful"
                    closable={false}
                    text={`Контроль адекватности CR-4: ${fullPipe.deviationText}`}
                  />
                ) : null}

                {fullPipe.points.length > 0 ? (
                  <div className="polar-layout">
                    <PolarSectionSvg pipe={fullPipe} size={200} />
                    <div className="field-stack">
                      <Typography styleType="subtitle-2" weight="bold">
                        Точки замера от {fullPipe.measuredAt} (нажмите для правки CR-3)
                      </Typography>
                      <div className="points-card-grid">
                        {fullPipe.points.map((v, idx) => (
                          <Button
                            key={idx}
                            htmlType="button"
                            size="s"
                            styleType={fullPipe.editReasons[idx] ? 'primary' : 'secondary'}
                            onClick={() => setEditPointIdx(idx)}
                          >
                            Т.{idx + 1}: {v === null ? 'Н/Д' : `${v.toFixed(1)} мм`}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </section>
            ) : (
              <>
                <section className="kpi-grid-3">
                  <div className="surface-panel field-stack">
                    <div className="toolbar-row">
                      <Typography styleType="subtitle-2" weight="bold">
                        ПВ 1 · Ду 1200 (Пилот)
                      </Typography>
                      <Tag.StatusTag status="error" variant="fill" size="s" closable={false}>
                        Замена: {pilotPipes.filter((p) => p.status === PIPE_STATUS.REPLACE).length}
                      </Tag.StatusTag>
                    </div>
                    <Typography styleType="caption-1">
                      Линия 1 · ПК 0–6 · Мин. толщина: 4,8 мм · Отклонения CR-4: 2
                    </Typography>
                    <ProgressBar progress={55} />
                  </div>
                  <div className="surface-panel field-stack">
                    <div className="toolbar-row">
                      <Typography styleType="subtitle-2" weight="bold">
                        ПВ 2 распределительный
                      </Typography>
                      <Tag.StatusTag status="warning" variant="fill" size="s" closable={false}>
                        Разворот: 4
                      </Tag.StatusTag>
                    </div>
                    <Typography styleType="caption-1">
                      Линия 2 · ПК 0–36+35 · Мин. толщина: 4,9 мм
                    </Typography>
                    <ProgressBar progress={78} />
                  </div>
                  <div className="surface-panel field-stack">
                    <div className="toolbar-row">
                      <Typography styleType="subtitle-2" weight="bold">
                        ПВ 3 распределительный
                      </Typography>
                      <Tag.StatusTag status="success" variant="outline" size="s" closable={false}>
                        В норме
                      </Tag.StatusTag>
                    </div>
                    <Typography styleType="caption-1">
                      ПК 36+35–96+14 · Мин. толщина: 8,4 мм
                    </Typography>
                    <ProgressBar progress={100} />
                  </div>
                </section>

                <section className="surface-panel field-stack" style={{ gap: 12 }}>
                  <div className="toolbar-row">
                    <Typography styleType="subtitle-1" weight="bold">
                      ПВ 1 → Линия 1 → Пикеты ПК 0–6
                    </Typography>
                    <Button
                      htmlType="button"
                      styleType="primary"
                      size="s"
                      onClick={() => setActiveTab('upload')}
                    >
                      Перейти к загрузке Excel
                    </Button>
                  </div>
                  <Table<PipeRecord>
                    cols={matrixCols}
                    data={pilotPipes}
                    keyName="id"
                    hiddenHeader
                    hiddenFooter
                    size="m"
                    width="100%"
                    columnActions={{
                      title: 'Паспорт',
                      width: 115,
                      buttons: [
                        {
                          title: 'Открыть',
                          styleType: 'secondary',
                          size: 'xs',
                          onClick: (row) => setFullPassportId((row as PipeRecord).id),
                        },
                      ],
                    }}
                  />
                </section>
              </>
            )
          ) : null}

          {activeTab === 'upload' ? (
            <div className="field-stack" style={{ gap: 16 }}>
              <section className="surface-panel field-stack" style={{ gap: 12 }}>
                <Typography styleType="subtitle-1" weight="bold">
                  Загрузка цехового Excel-файла (FR-6 / миграция FR-14)
                </Typography>
                <Steps itemsCount={3} currentItem={uploadStep} onStepClick={setUploadStep} />
                <div className="flags-wrap">
                  <Tag.StatusTag status={uploadStep >= 1 ? 'edited' : 'neutral'} variant="outline" size="s" closable={false}>
                    1. Выбор файла .xlsx
                  </Tag.StatusTag>
                  <Tag.StatusTag status={uploadStep >= 2 ? 'edited' : 'neutral'} variant="outline" size="s" closable={false}>
                    2. Раскрытие объединённых ячеек
                  </Tag.StatusTag>
                  <Tag.StatusTag status={uploadStep >= 3 ? 'success' : 'neutral'} variant="outline" size="s" closable={false}>
                    3. Пересчёт и контроль CR-4 / CR-3
                  </Tag.StatusTag>
                </div>
                <div className="toolbar-row">
                  <Upload uploaderSize="m" styleType="primary" accept=".xlsx" onChange={() => setUploadStep(3)}>
                    Загрузить .xlsx файл (до 100 МБ)
                  </Upload>
                  <Typography styleType="caption-1">
                    Шаг {uploadStep} из 3: выбор файла → раскрытие объединённых ячеек → пересчёт и
                    отчёт CR-4 / CR-3
                  </Typography>
                </div>
              </section>

              <section className="surface-panel field-stack" style={{ gap: 12 }}>
                <Typography styleType="subtitle-2" weight="bold">
                  Журнал загрузок и выявленные отклонения
                </Typography>
                <InlineMessage
                  status="error"
                  type="colorful"
                  closable={false}
                  text="Отклонения CR-4 в последней загрузке (2): труба 1,0,1 (Т.4: Δ = −1,9 мм), труба 1,1,1 (Т.3: Δ = −1,7 мм)."
                />
                <Table<UploadLogRow>
                  cols={uploadCols}
                  data={UPLOAD_HISTORY}
                  keyName="id"
                  hiddenHeader
                  hiddenFooter
                  size="m"
                  width="100%"
                />
              </section>
            </div>
          ) : null}

          {activeTab === 'dicts' ? (
            <div className="two-col-grid">
              <section className="surface-panel field-stack" style={{ gap: 12 }}>
                <Typography styleType="subtitle-1" weight="bold">
                  Секторный профиль (CR-2) и коэффициент «Угловая» (CR-5)
                </Typography>
                <Typography styleType="caption-1">
                  Базовая ставка каскада FR-4: 4,5 мм/год · Угловое смещение CR-1: полшага (0,5 × 360°/N)
                </Typography>
                <div className="field-stack" style={{ gap: 10 }}>
                  <div className="toolbar-row">
                    <Typography styleType="body-2">Верх / Низ (315–45°, 135–225°), k:</Typography>
                    <div className="toolbar-group">
                      <InputNumber
                        value={kTop}
                        min={0}
                        max={5}
                        step={0.1}
                        onChange={(v) => setKTop(typeof v === 'number' ? v : 0)}
                      />
                      <Tag.StatusTag status="neutral" variant="outline" size="s" closable={false}>
                        {(4.5 * kTop).toFixed(2)} мм/год
                      </Tag.StatusTag>
                    </div>
                  </div>
                  <div className="toolbar-row">
                    <Typography styleType="body-2">Бока 3ч / 9ч (45–135°, 225–315°), k:</Typography>
                    <div className="toolbar-group">
                      <InputNumber
                        value={kSide}
                        min={0}
                        max={5}
                        step={0.1}
                        onChange={(v) => setKSide(typeof v === 'number' ? v : 0)}
                      />
                      <Tag.StatusTag status="warning" variant="outline" size="s" closable={false}>
                        {(4.5 * kSide).toFixed(2)} мм/год
                      </Tag.StatusTag>
                    </div>
                  </div>
                  <div className="toolbar-row">
                    <Typography styleType="body-2">Коэффициент «Угловая» (CR-5), K:</Typography>
                    <div className="toolbar-group">
                      <InputNumber
                        value={kCorner}
                        min={0}
                        max={5}
                        step={0.1}
                        onChange={(v) => setKCorner(typeof v === 'number' ? v : 1)}
                      />
                      <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
                        Бок + угл.: {(4.5 * kSide * kCorner).toFixed(2)} мм/год
                      </Tag.StatusTag>
                    </div>
                  </div>
                </div>
              </section>

              <section className="surface-panel field-stack" style={{ gap: 12 }}>
                <Typography styleType="subtitle-1" weight="bold">
                  Режим «По истории» (CR-6) и пороги К-1 (FR-5)
                </Typography>
                <Switch
                  checked={histEnabled}
                  size="m"
                  labelPosition="right"
                  onChange={(e) => setHistEnabled(e.target.checked)}
                >
                  Прогноз по истории замеров (МНК) включён
                </Switch>
                <div className="toolbar-group">
                  <Typography styleType="body-2">Мин. послед. лет:</Typography>
                  <InputNumber
                    value={histYears}
                    min={2}
                    max={10}
                    step={1}
                    onChange={(v) => setHistYears(typeof v === 'number' ? v : 3)}
                  />
                  <Typography styleType="body-2">Порог отклонения CR-4 (мм):</Typography>
                  <InputNumber
                    value={devMm}
                    min={0.1}
                    max={10}
                    step={0.1}
                    onChange={(v) => setDevMm(typeof v === 'number' ? v : 1.5)}
                  />
                </div>
                <Divider />
                <Typography styleType="subtitle-3" weight="bold">
                  Критические толщины К-1 (валидация FR-5: разворот ≥ замена)
                </Typography>
                <div className="toolbar-group">
                  <Typography styleType="body-2">Замена (мм):</Typography>
                  <InputNumber
                    value={tReplace}
                    min={1}
                    max={20}
                    step={0.5}
                    onChange={(v) => setTReplace(typeof v === 'number' ? v : 5)}
                  />
                  <Typography styleType="body-2">Разворот (мм):</Typography>
                  <InputNumber
                    value={tTurn}
                    min={1}
                    max={20}
                    step={0.5}
                    onChange={(v) => setTTurn(typeof v === 'number' ? v : 6)}
                  />
                </div>
                <InlineMessage
                  status={thresholdInvalid ? 'error' : 'success'}
                  type="colorful"
                  closable={false}
                  text={
                    thresholdInvalid
                      ? `Ошибка валидации FR-5: толщина разворота (${tTurn} мм) не может быть меньше толщины замены (${tReplace} мм).`
                      : `Правило целостности соблюдено: разворот (${tTurn} мм) ≥ замена (${tReplace} мм).`
                  }
                />
              </section>
            </div>
          ) : null}

          {activeTab === 'access' ? (
            <section className="surface-panel field-stack" style={{ gap: 12 }}>
              <div className="toolbar-row">
                <Typography styleType="subtitle-1" weight="bold">
                  Сопоставление групп AD/LDAP и локальные учётные записи (FR-1)
                </Typography>
                <Badge status="success" indicator="dot" text="Локальный dev-режим (адаптер AD/LDAP подключён)" />
              </div>
              <Table<RoleRow>
                cols={roleCols}
                data={ROLE_ROWS}
                keyName="id"
                hiddenHeader
                hiddenFooter
                size="m"
                width="100%"
              />
            </section>
          ) : null}
        </main>

        <EditPointModal
          open={editPointIdx !== null}
          pipe={fullPipe}
          pointIndex={editPointIdx}
          onClose={() => setEditPointIdx(null)}
          onSave={handleSavePoint}
        />
      </div>
    </DefaultThemeProvider>
  )
}
