import React, { useEffect, useState } from 'react'
import {
  Button,
  Checkbox,
  Divider,
  Drawer,
  InlineMessage,
  Input,
  InputNumber,
  Selector,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'svs-react-ui'
import type { TabItem, TableColProps } from 'svs-react-ui'
import { CheckIconM, PlusIconM } from 'svs-react-ui/icons'
import { DiffBox, DiffPill } from './DiffBadge'
import { TODAY_RU, type MockPipe, type MockPoint, type ThresholdGroup } from './mockData'

interface PipePassportDrawerProps {
  pipe: MockPipe | null
  thresholds: ThresholdGroup
  showDiff: boolean
  onClose: () => void
  onSaveAttributes: (updated: MockPipe) => void
}

function statusTag(code: MockPipe['status_code']): 'error' | 'warning' | 'success' | 'neutral' {
  if (code === 'replace') return 'error'
  if (code === 'turn') return 'warning'
  if (code === 'operate') return 'success'
  return 'neutral'
}

export const PipePassportDrawer: React.FC<PipePassportDrawerProps> = ({
  pipe,
  thresholds,
  showDiff,
  onClose,
  onSaveAttributes,
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'attributes'>('profile')
  const [viewMode, setViewMode] = useState<string>('forecast')
  const [savedNotice, setSavedNotice] = useState('')

  // Inline attributes form state (4c)
  const [lengthM, setLengthM] = useState<number>(10)
  const [groupCode, setGroupCode] = useState<'К-1' | 'К-2' | 'К-3'>('К-1')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [isCorner, setIsCorner] = useState(false)
  const [isCrossing, setIsCrossing] = useState(false)
  const [isMeasurable, setIsMeasurable] = useState(true)
  const [customPeriod, setCustomPeriod] = useState<number | null>(null)
  const [newRepair, setNewRepair] = useState('')

  useEffect(() => {
    if (!pipe) return
    setActiveTab('profile')
    setViewMode('forecast')
    setSavedNotice('')
    setLengthM(pipe.length_m)
    setGroupCode(pipe.group_code)
    setLatitude(pipe.latitude)
    setLongitude(pipe.longitude)
    setIsCorner(pipe.is_corner)
    setIsCrossing(pipe.is_crossing)
    setIsMeasurable(pipe.is_measurable)
    setCustomPeriod(pipe.custom_period_months)
    setNewRepair('')
  }, [pipe])

  if (!pipe) return null

  const activeHist =
    viewMode !== 'forecast'
      ? pipe.measurements.find((m) => String(m.id) === viewMode) ?? null
      : null

  const polarPoints =
    viewMode === 'forecast'
      ? pipe.projected_points.map((p) => ({
          point_index: p.point_index,
          angle_deg: p.angle_deg,
          value: p.forecast_mm,
          isLimiting: pipe.limiting_point_index === p.point_index,
        }))
      : (activeHist?.points ?? []).map((p) => ({
          point_index: p.point_index,
          angle_deg: p.angle_deg,
          value: p.thickness_mm,
          isLimiting: false,
        }))

  const cx = 100
  const cy = 100
  const radius = 70
  const maxRef = 14
  const svgCoords = polarPoints.map((pt) => {
    const rad = ((pt.angle_deg - 90) * Math.PI) / 180
    const rVal =
      pt.value === null ? radius * 0.9 : Math.max(8, Math.min(radius, (pt.value / maxRef) * radius))
    return {
      ...pt,
      x: cx + Math.cos(rad) * rVal,
      y: cy + Math.sin(rad) * rVal,
      lx: cx + Math.cos(rad) * (radius + 14),
      ly: cy + Math.sin(rad) * (radius + 14) + 3,
    }
  })

  const polyStr = svgCoords
    .filter((c) => c.value !== null)
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ')

  const forecastCols: TableColProps<MockPoint>[] = [
    {
      name: 'point_index',
      title: 'Точка',
      width: 72,
      render: (v) => (
        <span>
          <b>Т.{String(v)}</b>
          {Number(v) === pipe.limiting_point_index ? ' ★' : ''}
        </span>
      ),
    },
    { name: 'angle_deg', title: 'Угол', width: 68, render: (v) => `${Number(v).toFixed(1)}°` },
    {
      name: 'fact_mm',
      title: 'Последний замер',
      width: 118,
      render: (v, r) => (
        <span>
          {v !== null ? `${Number(v).toFixed(2)} мм` : 'Н/Д'}
          {r.prev_mm !== null && v !== null && Number(v) > r.prev_mm ? (
            <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
              ↑ было {r.prev_mm.toFixed(1)}
            </Tag.StatusTag>
          ) : null}
        </span>
      ),
    },
    {
      name: 'rate_mm_per_year',
      title: 'Скорость Vᵢ',
      width: 98,
      render: (v) => `${Number(v).toFixed(2)} мм/г`,
    },
    {
      name: 'forecast_mm',
      title: `Прогноз (${TODAY_RU})`,
      width: 125,
      render: (v, r) =>
        v === null ? (
          '—'
        ) : (
          <b
            style={{
              color:
                Number(v) <= thresholds.emergency_thickness_mm
                  ? '#991b1b'
                  : Number(v) <= thresholds.replace_thickness_mm
                    ? '#dc2626'
                    : Number(v) <= thresholds.turn_thickness_mm
                      ? '#d97706'
                      : undefined,
            }}
          >
            {Number(v).toFixed(2)} мм{r.point_index === pipe.limiting_point_index ? ' (мин.)' : ''}
          </b>
        ),
    },
  ]

  const histCols: TableColProps<{
    point_index: number
    angle_deg: number
    thickness_mm: number | null
    rate_mm_per_year: number
  }>[] = [
    { name: 'point_index', title: 'Точка', width: 70, render: (v) => `Т.${String(v)}` },
    { name: 'angle_deg', title: 'Угол', width: 75, render: (v) => `${Number(v).toFixed(1)}°` },
    {
      name: 'thickness_mm',
      title: 'Факт толщины',
      width: 130,
      render: (v) => (v !== null ? <b>{Number(v).toFixed(2)} мм</b> : 'Нет доступа'),
    },
    {
      name: 'rate_mm_per_year',
      title: 'Скорость',
      render: (v) => `${Number(v).toFixed(2)} мм/г`,
    },
  ]

  const handleSaveAttr = () => {
    const updatedRepairs = newRepair.trim() ? [...pipe.repairs, newRepair.trim()] : pipe.repairs
    onSaveAttributes({
      ...pipe,
      length_m: lengthM,
      group_code: groupCode,
      latitude,
      longitude,
      is_corner: isCorner,
      is_crossing: isCrossing,
      is_measurable: isMeasurable,
      custom_period_months: customPeriod,
      repairs: updatedRepairs,
    })
    setNewRepair('')
    setSavedNotice('Атрибуты сохранены внутри Паспорта. Прогноз трубы пересчитан.')
  }

  return (
    <Drawer
      open={Boolean(pipe)}
      onClose={onClose}
      placement="right"
      width={730}
      title={`Паспорт трубы ${pipe.label}`}
    >
      <div className="field-stack" style={{ gap: 14 }}>
        <div className="toolbar-row">
          <Typography styleType="body-2">
            {pipe.pipeline} → {pipe.line} → {pipe.picket}
          </Typography>
          <div className="toolbar-group" style={{ gap: 6 }}>
            <Tag.StatusTag status={statusTag(pipe.status_code)} variant="outline" size="m" closable={false}>
              {pipe.recommendation}
            </Tag.StatusTag>
            {pipe.is_emergency ? (
              <Tag.StatusTag status="error" variant="filled" size="m" closable={false}>
                Аварийная ≤ {thresholds.emergency_thickness_mm} мм
              </Tag.StatusTag>
            ) : null}
            <DiffPill
              show={showDiff}
              kind="removed"
              label="Убрана модалка «Атрибуты»"
              refCode="п. 4c"
              was="Кнопка «Атрибуты» открывала отдельную модалку поверх Паспорта."
              now="Атрибуты перенесены на вкладку «Атрибуты и ремонты» внутри Паспорта."
            />
          </div>
        </div>

        <DiffBox
          show={showDiff}
          kind="changed"
          badgeLabel="Вкладки внутри Паспорта"
          refCode="п. 4c"
          was="Атрибуты открывались во всплывающем модальном окне."
          now="Единый Паспорт с двумя вкладками: «Профиль и замеры» и «Атрибуты и ремонты»."
        >
          <Tabs
            activeKey={activeTab}
            onChange={(k) => setActiveTab(String(k) as 'profile' | 'attributes')}
            size="s"
            items={
              [
                { key: 'profile', label: 'Профиль и замеры' },
                { key: 'attributes', label: 'Атрибуты и ремонты' },
              ] satisfies TabItem[]
            }
          />
        </DiffBox>

        {activeTab === 'profile' ? (
          <div className="field-stack" style={{ gap: 12 }}>
            {pipe.has_deviation ? (
              <InlineMessage
                status="error"
                type="colorful"
                closable={false}
                text={pipe.deviation_summary}
              />
            ) : null}

            <DiffBox
              show={showDiff}
              kind="changed"
              badgeLabel="Прозрачная мин. толщина + термин"
              refCode="п. 4b, 5c"
              was="Одна цифра «Мин. толщина» на дату кэша (не совпадала ни с замером, ни с сегодня) и непонятное «История ремонтов»."
              now="Раздельно показаны «Прогноз на 25.12.2026» (с лимитирующей точкой Т.k и V_k) и «Последний замер»; переименовано в «История замен и разворотов (М / Р)»."
            >
              <div className="meta-grid-3">
                <div className="meta-cell">
                  <Typography styleType="caption-2">Мин. толщина (прогноз на {TODAY_RU})</Typography>
                  <Typography styleType="subtitle-1" weight="bold">
                    {pipe.projected_min_mm !== null ? `${pipe.projected_min_mm.toFixed(2)} мм` : '—'}
                  </Typography>
                  {pipe.limiting_point_index ? (
                    <Typography styleType="caption-2">
                      Лимитирует <b>Т.{pipe.limiting_point_index}</b> (V = {pipe.limiting_point_rate?.toFixed(2)} мм/г)
                    </Typography>
                  ) : null}
                </div>
                <div className="meta-cell">
                  <Typography styleType="caption-2">
                    Последний замер {pipe.last_measured_at ? `(${pipe.last_measured_at.split('-').reverse().join('.')})` : ''}
                  </Typography>
                  <Typography styleType="subtitle-1" weight="bold">
                    {pipe.last_measured_min_mm !== null ? `${pipe.last_measured_min_mm.toFixed(2)} мм` : '—'}
                  </Typography>
                  <Typography styleType="caption-2">Факт до прогнозирования</Typography>
                </div>
                <div className="meta-cell">
                  <Typography styleType="caption-2">Крайний срок ТОиР</Typography>
                  <Typography styleType="subtitle-1" weight="bold">
                    {pipe.due_date}
                  </Typography>
                  <Typography styleType="caption-2">Группа {pipe.group_code} · L = {pipe.length_m} м</Typography>
                </div>
                <div className="meta-cell">
                  <Typography styleType="caption-2">Режим расчёта</Typography>
                  <Typography styleType="caption-1" weight="semibold">
                    {pipe.calc_mode_label}
                  </Typography>
                </div>
                <div className="meta-cell">
                  <Typography styleType="caption-2">Пороги группы {pipe.group_code}</Typography>
                  <Typography styleType="caption-1" weight="semibold">
                    Авар. {thresholds.emergency_thickness_mm} / Зам. {thresholds.replace_thickness_mm} / Разв.{' '}
                    {thresholds.turn_thickness_mm} мм
                  </Typography>
                </div>
                <div className="meta-cell">
                  <Tooltip
                    placement="top"
                    autoPosition
                    appendToBody
                    title="Зачем нужна эта история?"
                    content="М — монтаж/замена (обнуляет старую историю), Р / Р/П — разворот на 180° (запрещает повторный разворот и включает приведение 180°)."
                  >
                    <Typography styleType="caption-2">
                      История замен и разворотов (М / Р) ⓘ
                    </Typography>
                  </Tooltip>
                  <Typography styleType="caption-1" weight="semibold">
                    {pipe.repairs.join(' · ') || 'Нет'}
                  </Typography>
                </div>
              </div>
            </DiffBox>

            <Divider />

            <DiffBox
              show={showDiff}
              kind="added"
              badgeLabel="Прогноз на сегодня по умолчанию"
              refCode="п. 4a"
              was="Полярная схема и таблица всегда показывали сырой последний замер."
              now="По умолчанию открыт «Прогноз на текущую дату (25.12.2026)» с переключением на исторические замеры."
            >
              <div className="field-stack" style={{ gap: 10, padding: 6 }}>
                <div className="toolbar-row">
                  <Typography styleType="subtitle-1" weight="bold">
                    Профиль сечения и толщины по точкам
                  </Typography>
                  {pipe.projected_points.length > 0 ? (
                    <Selector
                      size="s"
                      width={310}
                      value={viewMode}
                      items={[
                        { label: `Прогноз на текущую дату (${TODAY_RU})`, value: 'forecast' },
                        ...pipe.measurements.map((m) => ({
                          label: `Факт замера от ${m.measured_at.split('-').reverse().join('.')} (Excel)`,
                          value: String(m.id),
                        })),
                      ]}
                      onChange={(v) => setViewMode(String(v))}
                    />
                  ) : null}
                </div>

                {pipe.projected_points.length > 0 ? (
                  <>
                    <div className="polar-layout">
                      <svg width={205} height={205} viewBox="0 0 200 200" role="img" aria-label={`Профиль трубы ${pipe.label}`}>
                        <circle cx={cx} cy={cy} r={radius} fill="none" stroke="#d9e0e8" strokeWidth="1.5" />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={(thresholds.emergency_thickness_mm / maxRef) * radius}
                          fill="none"
                          stroke="#7f1d1d"
                          strokeDasharray="2 2"
                          strokeWidth="1.2"
                        />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={(thresholds.replace_thickness_mm / maxRef) * radius}
                          fill="none"
                          stroke="#dc2626"
                          strokeDasharray="3 3"
                          strokeWidth="1.2"
                        />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={(thresholds.turn_thickness_mm / maxRef) * radius}
                          fill="none"
                          stroke="#d97706"
                          strokeDasharray="3 3"
                          strokeWidth="1.1"
                        />
                        <line x1={cx} y1={18} x2={cx} y2={182} stroke="#e2e8f0" strokeWidth="1" />
                        <line x1={18} y1={cy} x2={182} y2={cy} stroke="#e2e8f0" strokeWidth="1" />
                        <text x={cx} y={12} textAnchor="middle" fontSize="9.5" fill="#64748b">
                          12ч (0°)
                        </text>
                        {polyStr ? (
                          <polygon
                            points={polyStr}
                            fill={viewMode === 'forecast' ? 'rgba(124, 58, 237, 0.14)' : 'rgba(0, 65, 160, 0.14)'}
                            stroke={viewMode === 'forecast' ? '#7c3aed' : '#0041a0'}
                            strokeWidth="1.8"
                          />
                        ) : null}
                        {svgCoords.map((c) => {
                          const fill =
                            c.value === null
                              ? '#94a3b8'
                              : c.value <= thresholds.emergency_thickness_mm
                                ? '#7f1d1d'
                                : c.value <= thresholds.replace_thickness_mm
                                  ? '#dc2626'
                                  : c.value <= thresholds.turn_thickness_mm
                                    ? '#d97706'
                                    : '#0041a0'
                          return (
                            <g key={c.point_index}>
                              <circle
                                cx={c.x}
                                cy={c.y}
                                r={c.isLimiting ? '5.5' : '3.8'}
                                fill={fill}
                                stroke="#ffffff"
                                strokeWidth={c.isLimiting ? '2' : '1'}
                              />
                              <text x={c.lx} y={c.ly} textAnchor="middle" fontSize="9" fill="currentColor" opacity="0.8">
                                Т.{c.point_index}
                              </text>
                            </g>
                          )
                        })}
                      </svg>
                      <div className="field-stack" style={{ gap: 6 }}>
                        <Typography styleType="subtitle-1" weight="bold">
                          {viewMode === 'forecast'
                            ? `Прогнозный профиль на ${TODAY_RU}`
                            : `Фактический замер от ${activeHist?.measured_at.split('-').reverse().join('.')}`}
                        </Typography>
                        <Typography styleType="body-2">
                          Формула расчёта каждой точки: <b>t(сегодня) = max(0, t(замер) − Vᵢ / 12 × Δмес)</b>.
                        </Typography>
                        <Typography styleType="caption-1">
                          Лимитирующая точка <b>★ Т.{pipe.limiting_point_index}</b> определяет минимальную толщину и срок ТОиР ({pipe.due_date}).
                        </Typography>
                      </div>
                    </div>

                    <div className="table-scroll-x">
                      {viewMode === 'forecast' ? (
                        <Table<MockPoint>
                          cols={forecastCols}
                          data={pipe.projected_points}
                          keyName="point_index"
                          hiddenHeader
                          hiddenFooter
                          size="s"
                          width="100%"
                        />
                      ) : (
                        <Table
                          cols={histCols}
                          data={activeHist?.points ?? []}
                          keyName="point_index"
                          hiddenHeader
                          hiddenFooter
                          size="s"
                          width="100%"
                        />
                      )}
                    </div>
                  </>
                ) : (
                  <InlineMessage
                    status="info"
                    type="default"
                    closable={false}
                    text="Труба не подлежит УЗТ-замеру — расчёт выполняется по периодичности от даты монтажа."
                  />
                )}
              </div>
            </DiffBox>
          </div>
        ) : (
          <DiffBox
            show={showDiff}
            kind="added"
            badgeLabel="Атрибуты встроены в Паспорт"
            refCode="п. 4c"
            was="Редактирование атрибутов открывалось в модальном окне поверх шторки; координаты не отображались."
            now="Все паспортные атрибуты, координаты и «История замен и разворотов (М / Р)» редактируются прямо здесь."
          >
            <div className="field-stack" style={{ gap: 12, padding: 6 }}>
              {savedNotice ? (
                <InlineMessage status="success" type="colorful" closable={false} text={savedNotice} />
              ) : null}

              <div className="modal-form-section">
                <Typography styleType="caption-1" weight="semibold">
                  Технические параметры и привязка
                </Typography>
                <div className="modal-grid-2">
                  <div className="modal-field">
                    <span className="modal-field__label">Группа критичности</span>
                    <Selector
                      size="m"
                      width="100%"
                      value={groupCode}
                      items={[
                        { label: 'К-1 (авар. 4 / зам. 5 / разв. 6 мм)', value: 'К-1' },
                        { label: 'К-2 (авар. 3 / зам. 4 / разв. 5 мм)', value: 'К-2' },
                        { label: 'К-3 (авар. 3 / зам. 4 / разв. 4,5 мм)', value: 'К-3' },
                      ]}
                      onChange={(v) => setGroupCode(String(v) as 'К-1' | 'К-2' | 'К-3')}
                    />
                  </div>
                  <div className="modal-field">
                    <span className="modal-field__label">Длина трубы, м</span>
                    <InputNumber
                      size="m"
                      wrapperStyle={{ width: '100%' }}
                      value={lengthM}
                      min={0.1}
                      max={200}
                      step={0.1}
                      precision={2}
                      onChange={(v) => setLengthM(typeof v === 'number' ? v : lengthM)}
                    />
                  </div>
                  <div className="modal-field">
                    <span className="modal-field__label">Широта</span>
                    <Input size="m" wrapperStyle={{ width: '100%' }} value={latitude} onChange={(e) => setLatitude(e.target.value)} />
                  </div>
                  <div className="modal-field">
                    <span className="modal-field__label">Долгота</span>
                    <Input size="m" wrapperStyle={{ width: '100%' }} value={longitude} onChange={(e) => setLongitude(e.target.value)} />
                  </div>
                </div>

                <div className="flags-wrap" style={{ gap: 14, paddingTop: 4 }}>
                  <Checkbox checked={isCorner} onChange={setIsCorner}>Угловая</Checkbox>
                  <Checkbox checked={isCrossing} onChange={setIsCrossing}>Переезд</Checkbox>
                  <Checkbox checked={isMeasurable} onChange={setIsMeasurable}>Возможен замер УЗТ</Checkbox>
                </div>

                {!isMeasurable ? (
                  <div className="modal-field" style={{ maxWidth: 260 }}>
                    <span className="modal-field__label">Периодичность замены (неизмер.), мес.</span>
                    <InputNumber
                      size="m"
                      wrapperStyle={{ width: '100%' }}
                      value={customPeriod ?? thresholds.non_measurable_period_months}
                      min={12}
                      max={180}
                      step={6}
                      onChange={(v) => setCustomPeriod(typeof v === 'number' ? v : null)}
                    />
                  </div>
                ) : null}
              </div>

              <div className="modal-form-section">
                <Typography styleType="caption-1" weight="semibold">
                  История замен и разворотов (М / Р)
                </Typography>
                <Typography styleType="caption-2">
                  Используется в расчётах: «М» задаёт начало службы трубы, «Р» / «Р/П» запрещает повторный разворот и включает приведение точек на 180°.
                </Typography>
                <div className="flags-wrap">
                  {pipe.repairs.length > 0 ? (
                    pipe.repairs.map((r, idx) => (
                      <Tag.StatusTag key={idx} status="edited" variant="outline" size="m" closable={false}>
                        {r}
                      </Tag.StatusTag>
                    ))
                  ) : (
                    <Typography styleType="caption-1">Записи отсутствуют</Typography>
                  )}
                </div>
                <div className="toolbar-group">
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <Input
                      size="m"
                      wrapperStyle={{ width: '100%' }}
                      value={newRepair}
                      placeholder="Добавить событие: например, 12.26 М или 05.26 Р"
                      onChange={(e) => setNewRepair(e.target.value)}
                    />
                  </div>
                  <Button
                    htmlType="button"
                    styleType="primary"
                    size="m"
                    beforeContent={newRepair.trim() ? <PlusIconM /> : <CheckIconM />}
                    onClick={handleSaveAttr}
                  >
                    Сохранить атрибуты
                  </Button>
                </div>
              </div>
            </div>
          </DiffBox>
        )}
      </div>
    </Drawer>
  )
}
