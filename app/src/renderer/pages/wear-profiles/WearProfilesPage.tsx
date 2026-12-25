import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, InlineMessage, InputNumber, Switch, Table, Tag, Typography } from 'svs-react-ui'
import type { TableColProps } from 'svs-react-ui'
import { CheckIconM } from 'svs-react-ui/icons'
import { validateSectorsCoverage } from '@domain/calcEngine'
import type {
  FeatureWearFactorDto,
  PipelineBriefDto,
  ScopeLevel,
  WearConfigDto,
  WearRateOverrideDto,
  WearSectorPointOverrideDto,
  WearSectorProfileDto,
  WearSettingsDto,
} from '@domain/types'
import { SectorProfileEditor } from '@/features/edit-wear-sectors/SectorProfileEditor'
import { slurryClient } from '@/shared/api/slurryClient'

interface PipelineRateRow extends PipelineBriefDto {
  effective_rate: number
  is_custom: boolean
}

export const WearProfilesPage: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const [config, setConfig] = useState<WearConfigDto | null>(null)
  const [globalRate, setGlobalRate] = useState(4.5)
  const [pipelineRates, setPipelineRates] = useState<Record<number, number | null>>({})
  const [settings, setSettings] = useState<WearSettingsDto | null>(null)
  const [sectors, setSectors] = useState<WearSectorProfileDto[]>([])
  const [pointOverrides, setPointOverrides] = useState<WearSectorPointOverrideDto[]>([])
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

      const pvRateMap: Record<number, number | null> = {}
      for (const pv of data.pipelines) {
        const hit = data.overrides.find(
          (o) => o.scope_level === 'pipeline' && o.scope_id === pv.id,
        )
        pvRateMap[pv.id] = hit ? hit.rate_mm_per_year : null
      }
      setPipelineRates(pvRateMap)
      setSettings(data.settings)
      setSectors(data.sectors)
      setPointOverrides(data.point_overrides)
      setFactors(data.feature_factors)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить настройки износа.')
    }
  }, [])

  useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  const sectorError = useMemo(() => validateSectorsCoverage(sectors), [sectors])

  const handleSave = async () => {
    if (!settings || !config || sectorError) return
    setSaving(true)
    setError('')
    setSavedMsg('')
    try {
      const overridesPayload: {
        scope_level: ScopeLevel
        scope_id: number
        rate_mm_per_year: number | null
      }[] = [{ scope_level: 'global', scope_id: 0, rate_mm_per_year: globalRate }]

      for (const pv of config.pipelines) {
        overridesPayload.push({
          scope_level: 'pipeline',
          scope_id: pv.id,
          rate_mm_per_year: pipelineRates[pv.id] ?? null,
        })
      }

      const res = await slurryClient.saveWearConfig({
        overrides: overridesPayload,
        settings,
        sectors: sectors.map(({ name, start_deg, end_deg, factor, sort_order }) => ({
          name,
          start_deg,
          end_deg,
          factor,
          sort_order,
        })),
        feature_factors: factors,
        point_overrides: pointOverrides,
      })
      setSavedMsg(`Параметры износа сохранены. Пересчитано труб: ${res.recalculated_pipes}.`)
      await loadConfig()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения параметров износа.')
    } finally {
      setSaving(false)
    }
  }

  const pipelineRows = useMemo<PipelineRateRow[]>(() => {
    if (!config) return []
    return config.pipelines.map((pv) => {
      const custom = pipelineRates[pv.id]
      const isCustom = custom !== null && custom !== undefined
      return {
        ...pv,
        effective_rate: isCustom ? custom : globalRate,
        is_custom: isCustom,
      }
    })
  }, [config, pipelineRates, globalRate])

  const lowerOverrides = useMemo(
    () =>
      (config?.overrides ?? []).filter(
        (o) => o.scope_level !== 'global' && o.scope_level !== 'pipeline',
      ),
    [config],
  )

  const pvRateCols: TableColProps<PipelineRateRow>[] = [
    {
      name: 'name',
      title: 'Пульповод',
      width: 240,
      render: (v, r) => (
        <Typography styleType="body-2" weight="semibold">
          {String(v)} <span style={{ opacity: 0.65 }}>(Ду {r.diameter_mm})</span>
        </Typography>
      ),
    },
    {
      name: 'effective_rate',
      title: 'Ставка износа, мм/год',
      width: 175,
      render: (_, r) => (
        <InputNumber
          size="s"
          wrapperStyle={{ width: '100%' }}
          value={r.effective_rate}
          min={0.1}
          max={40}
          step={0.5}
          precision={2}
          disabled={!canEdit}
          onChange={(v) => {
            if (typeof v === 'number') {
              setSavedMsg('')
              setPipelineRates((prev) => ({ ...prev, [r.id]: v }))
            }
          }}
        />
      ),
    },
    {
      name: 'diameter_mm',
      title: 'В месяц',
      width: 120,
      render: (_, r) => `${(r.effective_rate / 12).toFixed(3)} мм/мес`,
    },
    {
      name: 'is_custom',
      title: 'Источник',
      width: 165,
      render: (_, r) =>
        r.is_custom ? (
          <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
            Индивидуальная
          </Tag.StatusTag>
        ) : (
          <Tag.StatusTag status="neutral" variant="outline" size="s" closable={false}>
            Наследуется ({globalRate.toFixed(2)})
          </Tag.StatusTag>
        ),
    },
    {
      name: 'id',
      title: '',
      width: 110,
      render: (_, r) =>
        canEdit && r.is_custom ? (
          <Button
            htmlType="button"
            styleType="link"
            size="s"
            onClick={() => {
              setSavedMsg('')
              setPipelineRates((prev) => ({ ...prev, [r.id]: null }))
            }}
          >
            Сбросить
          </Button>
        ) : null,
    },
  ]

  const lowerCols: TableColProps<WearRateOverrideDto>[] = [
    { name: 'scope_level', title: 'Уровень', width: 120 },
    { name: 'scope_label', title: 'Объект', width: 280 },
    {
      name: 'rate_mm_per_year',
      title: 'Скорость, мм/год',
      width: 150,
      render: (v) => <b>{Number(v).toFixed(2)} мм/год</b>,
    },
  ]

  const cornerFactor = factors.find((f) => f.feature_key === 'is_corner')?.factor ?? 1.0
  const crossingFactor = factors.find((f) => f.feature_key === 'is_crossing')?.factor ?? 1.0

  const updateFactor = (key: string, nextVal: number) => {
    setFactors((prev) => prev.map((f) => (f.feature_key === key ? { ...f, factor: nextVal } : f)))
  }

  if (!settings || !config) {
    return error ? (
      <InlineMessage status="error" type="colorful" closable={false} text={error} />
    ) : null
  }

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}
      {savedMsg ? (
        <InlineMessage status="success" type="colorful" closable={false} text={savedMsg} />
      ) : null}

      <div className="surface-panel field-stack" style={{ gap: 12 }}>
        <div className="toolbar-row">
          <div className="field-stack" style={{ gap: 2 }}>
            <Typography styleType="title-3" weight="bold">
              Ставки износа по каждому пульповоду и каскад
            </Typography>
            <Typography styleType="caption-1">
              Задайте глобальную базу и индивидуальную скорость износа (мм/год) для любого пульповода
            </Typography>
          </div>
          <div className="toolbar-group" style={{ gap: 12 }}>
            {canEdit ? (
              <div style={{ width: 180 }}>
                <Typography styleType="caption-2">Глобально (мм/год)</Typography>
                <InputNumber
                  size="m"
                  wrapperStyle={{ width: '100%' }}
                  value={globalRate}
                  min={0.1}
                  max={40}
                  step={0.5}
                  precision={2}
                  onChange={(v) => setGlobalRate(typeof v === 'number' ? v : 4.5)}
                />
              </div>
            ) : null}
            {canEdit ? (
              <Button
                htmlType="button"
                styleType="primary"
                size="m"
                disabled={saving || Boolean(sectorError)}
                beforeContent={<CheckIconM />}
                onClick={() => void handleSave()}
              >
                {saving ? 'Пересчёт...' : 'Сохранить и пересчитать'}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="table-scroll-x" style={{ maxHeight: 320, overflowY: 'auto' }}>
          <Table<PipelineRateRow>
            cols={pvRateCols}
            data={pipelineRows}
            keyName="id"
            hiddenHeader
            hiddenFooter
            size="s"
            width="100%"
          />
        </div>

        {lowerOverrides.length > 0 ? (
          <div className="field-stack" style={{ gap: 6 }}>
            <Typography styleType="caption-1" weight="semibold">
              Индивидуальные переопределения на уровне Линия / Пикет / Труба ({lowerOverrides.length})
            </Typography>
            <div className="table-scroll-x">
              <Table<WearRateOverrideDto>
                cols={lowerCols}
                data={lowerOverrides}
                keyName="id"
                hiddenHeader
                hiddenFooter
                size="s"
                width="100%"
              />
            </div>
          </div>
        ) : null}
      </div>

      <div className="two-col-grid">
        <div className="surface-panel field-stack" style={{ gap: 12 }}>
          <Typography styleType="subtitle-1" weight="bold">
            Секторный профиль и индивидуальные точки сечения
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

          <SectorProfileEditor
            sectors={sectors}
            pointOverrides={pointOverrides}
            availablePointCounts={config.available_point_counts}
            settings={settings}
            baseRate={globalRate}
            canEdit={canEdit}
            onChangeSectors={setSectors}
            onChangePointOverrides={setPointOverrides}
          />
        </div>

        <div className="surface-panel field-stack" style={{ gap: 12 }}>
          <Typography styleType="subtitle-1" weight="bold">
            Коэффициенты признаков, история замеров и отклонения
          </Typography>

          <div className="modal-grid-2">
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

          <div className="toolbar-row">
            <Typography styleType="body-2">
              Прогноз по истории замеров (с приведением разворота 180°)
            </Typography>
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
                  setSettings({
                    ...settings,
                    min_consecutive_years: typeof v === 'number' ? v : 3,
                  })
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
                  setSettings({
                    ...settings,
                    deviation_threshold_mm: typeof v === 'number' ? v : 1.5,
                  })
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
                  setSettings({
                    ...settings,
                    deviation_threshold_pct: typeof v === 'number' ? v : 30,
                  })
                }
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
