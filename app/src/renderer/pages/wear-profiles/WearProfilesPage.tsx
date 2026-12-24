import React, { useCallback, useEffect, useState } from 'react'
import { Button, InlineMessage, InputNumber, Switch, Table, Tag, Typography } from 'svs-react-ui'
import type { TableColProps } from 'svs-react-ui'
import { CheckIconM } from 'svs-react-ui/icons'
import type {
  FeatureWearFactorDto,
  WearConfigDto,
  WearRateOverrideDto,
  WearSectorProfileDto,
  WearSettingsDto,
} from '@domain/types'
import { slurryClient } from '@/shared/api/slurryClient'

export const WearProfilesPage: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const [config, setConfig] = useState<WearConfigDto | null>(null)
  const [globalRate, setGlobalRate] = useState(4.5)
  const [settings, setSettings] = useState<WearSettingsDto | null>(null)
  const [sectors, setSectors] = useState<WearSectorProfileDto[]>([])
  const [factors, setFactors] = useState<FeatureWearFactorDto[]>([])
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [error, setError] = useState('')

  const loadConfig = useCallback(async () => {
    setError('')
    try {
      const data = await slurryClient.getWearConfig()
      setConfig(data)
      const g = data.overrides.find((o) => o.scope_level === 'global')
      setGlobalRate(g?.rate_mm_per_year ?? 4.5)
      setSettings(data.settings)
      setSectors(data.sectors)
      setFactors(data.feature_factors)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить настройки износа.')
    }
  }, [])

  useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  const handleSave = async () => {
    if (!settings) return
    setSaving(true)
    setError('')
    setSavedMsg('')
    try {
      const res = await slurryClient.saveWearConfig({
        overrides: [{ scope_level: 'global', scope_id: 0, rate_mm_per_year: globalRate }],
        settings,
        sectors: sectors.map(({ name, start_deg, end_deg, factor, sort_order }) => ({
          name,
          start_deg,
          end_deg,
          factor,
          sort_order,
        })),
        feature_factors: factors,
      })
      setSavedMsg(`Параметры износа сохранены. Пересчитано труб: ${res.recalculated_pipes}.`)
      await loadConfig()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения параметров износа.')
    } finally {
      setSaving(false)
    }
  }

  const overrideCols: TableColProps<WearRateOverrideDto>[] = [
    { name: 'scope_level', title: 'Уровень', width: 130 },
    { name: 'scope_label', title: 'Объект', width: 250 },
    {
      name: 'rate_mm_per_year',
      title: 'Скорость, мм/год',
      width: 170,
      render: (v) => <b>{Number(v).toFixed(2)} мм/год</b>,
    },
    {
      name: 'id',
      title: 'В месяц',
      width: 150,
      render: (_, r) => `${(r.rate_mm_per_year / 12).toFixed(3)} мм/мес`,
    },
    {
      name: 'scope_id',
      title: 'Источник',
      render: () => (
        <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
          Собственное значение
        </Tag.StatusTag>
      ),
    },
  ]

  const topBottomFactor = sectors[0]?.factor ?? 1.0
  const sideFactor = sectors[1]?.factor ?? 1.0
  const cornerFactor = factors.find((f) => f.feature_key === 'is_corner')?.factor ?? 1.0
  const crossingFactor = factors.find((f) => f.feature_key === 'is_crossing')?.factor ?? 1.0

  const updateTopBottom = (nextVal: number) => {
    setSectors((prev) =>
      prev.map((s, idx) => (idx === 0 || idx === 2 ? { ...s, factor: nextVal } : s)),
    )
  }

  const updateSides = (nextVal: number) => {
    setSectors((prev) =>
      prev.map((s, idx) => (idx === 1 || idx === 3 ? { ...s, factor: nextVal } : s)),
    )
  }

  const updateFactor = (key: string, nextVal: number) => {
    setFactors((prev) =>
      prev.map((f) => (f.feature_key === key ? { ...f, factor: nextVal } : f)),
    )
  }

  if (!settings || !config) {
    return error ? (
      <InlineMessage status="error" type="colorful" closable={false} text={error} />
    ) : null
  }

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}
      {savedMsg ? <InlineMessage status="success" type="colorful" closable={false} text={savedMsg} /> : null}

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
            <div style={{ width: 190 }}>
              <Typography styleType="caption-2">Глобально (мм/год)</Typography>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={globalRate}
                min={0.1}
                max={30}
                step={0.5}
                precision={2}
                onChange={(v) => setGlobalRate(typeof v === 'number' ? v : 4.5)}
              />
            </div>
          ) : null}
        </div>
        <div className="table-scroll-x">
          <Table<WearRateOverrideDto>
            cols={overrideCols}
            data={config.overrides}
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
              checked={settings.angular_offset_mode === 'half_step'}
              disabled={!canEdit}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  angular_offset_mode: e.target.checked ? 'half_step' : 'custom',
                  custom_offset_deg: e.target.checked ? 22.5 : 0,
                })
              }
            />
          </div>

          <div className="sector-preview-box">
            <svg width="112" height="112" viewBox="0 0 120 120" aria-label="Секторный профиль износа">
              <circle cx="60" cy="60" r="46" fill="none" stroke="#94a3b8" strokeWidth="10" strokeOpacity="0.25" />
              <path
                d="M 38 20 A 46 46 0 0 1 82 20"
                fill="none"
                stroke={topBottomFactor === 0 ? '#16a34a' : '#f59e0b'}
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d="M 82 100 A 46 46 0 0 1 38 100"
                fill="none"
                stroke={topBottomFactor === 0 ? '#16a34a' : '#f59e0b'}
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d="M 96 32 A 46 46 0 0 1 96 88"
                fill="none"
                stroke={sideFactor >= 1.3 ? '#dc2626' : '#0284c7'}
                strokeWidth="10"
                strokeLinecap="round"
              />
              <path
                d="M 24 88 A 46 46 0 0 1 24 32"
                fill="none"
                stroke={sideFactor >= 1.3 ? '#dc2626' : '#0284c7'}
                strokeWidth="10"
                strokeLinecap="round"
              />
              {Array.from({ length: 8 }, (_, idx) => {
                const deg = idx * 45 + (settings.angular_offset_mode === 'half_step' ? 22.5 : 0)
                const rad = ((deg - 90) * Math.PI) / 180
                return (
                  <circle
                    key={idx}
                    cx={60 + 46 * Math.cos(rad)}
                    cy={60 + 46 * Math.sin(rad)}
                    r="4"
                    fill="#ffffff"
                    stroke="#002f6c"
                    strokeWidth="2"
                  />
                )
              })}
              <text x="60" y="57" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">
                {settings.angular_offset_mode === 'half_step' ? '+22,5°' : '0°'}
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
                Боковые (3ч / 9ч): <b>{(globalRate * cornerFactor * sideFactor).toFixed(2)} мм/год</b>
              </Typography>
              <Typography styleType="caption-1">
                Верх / Низ (12ч / 6ч): <b>{(globalRate * cornerFactor * topBottomFactor).toFixed(2)} мм/год</b>
              </Typography>
            </div>
          </div>

          <div className="modal-grid-2">
            <div className="modal-field">
              <span className="modal-field__label">Коэф. Верх / Низ</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={topBottomFactor}
                min={0}
                max={5}
                step={0.1}
                precision={1}
                disabled={!canEdit}
                onChange={(v) => updateTopBottom(typeof v === 'number' ? v : 0)}
              />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Коэф. Боковые (3ч / 9ч)</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={sideFactor}
                min={0}
                max={5}
                step={0.1}
                precision={1}
                disabled={!canEdit}
                onChange={(v) => updateSides(typeof v === 'number' ? v : 1)}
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
                onChange={(v) => updateFactor('is_corner', typeof v === 'number' ? v : 1)}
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
                onChange={(v) => updateFactor('is_crossing', typeof v === 'number' ? v : 1)}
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
              checked={settings.historical_enabled}
              disabled={!canEdit}
              onChange={(e) => setSettings({ ...settings, historical_enabled: e.target.checked })}
            />
          </div>
          <div className="modal-grid-2">
            <div className="modal-field">
              <span className="modal-field__label">Последовательных лет истории</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={settings.min_consecutive_years}
                min={2}
                max={10}
                step={1}
                disabled={!canEdit || !settings.historical_enabled}
                onChange={(v) =>
                  setSettings({ ...settings, min_consecutive_years: typeof v === 'number' ? v : 3 })
                }
              />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Порог аномалии скорости, мм/год</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={settings.anomaly_rate_threshold_mm_year}
                min={5}
                max={50}
                step={1}
                disabled={!canEdit}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    anomaly_rate_threshold_mm_year: typeof v === 'number' ? v : 15,
                  })
                }
              />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Порог отклонения прогноза, мм</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={settings.deviation_threshold_mm}
                min={0.5}
                max={10}
                step={0.1}
                precision={1}
                disabled={!canEdit}
                onChange={(v) =>
                  setSettings({ ...settings, deviation_threshold_mm: typeof v === 'number' ? v : 1.5 })
                }
              />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Порог отклонения прогноза, %</span>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={settings.deviation_threshold_pct}
                min={5}
                max={100}
                step={5}
                disabled={!canEdit}
                onChange={(v) =>
                  setSettings({ ...settings, deviation_threshold_pct: typeof v === 'number' ? v : 30 })
                }
              />
            </div>
          </div>

          {canEdit ? (
            <div style={{ marginTop: 'auto', paddingTop: 6 }}>
              <Button
                htmlType="button"
                styleType="primary"
                size="m"
                disabled={saving}
                beforeContent={<CheckIconM />}
                onClick={() => void handleSave()}
              >
                {saving ? 'Пересчёт...' : 'Сохранить и пересчитать пульповоды'}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
