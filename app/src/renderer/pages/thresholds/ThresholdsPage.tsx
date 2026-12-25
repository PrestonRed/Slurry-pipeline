import React, { useCallback, useEffect, useState } from 'react'
import { Button, InlineMessage, InputNumber, Table, Tag, Typography } from 'svs-react-ui'
import type { TableColProps } from 'svs-react-ui'
import { CheckIconM } from 'svs-react-ui/icons'
import type { CriticalityGroupDto, CriticalityLevelDto } from '@domain/types'
import { slurryClient } from '@/shared/api/slurryClient'

export const ThresholdsPage: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const [groups, setGroups] = useState<CriticalityGroupDto[]>([])
  const [levels, setLevels] = useState<CriticalityLevelDto[]>([])
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [error, setError] = useState('')

  const loadData = useCallback(async () => {
    setError('')
    try {
      const data = await slurryClient.getThresholds()
      setGroups(data.groups)
      setLevels(data.levels)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить справочник порогов.')
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const invalidGroups = groups.filter(
    (g) =>
      g.emergency_thickness_mm < 0 ||
      g.emergency_thickness_mm > g.replace_thickness_mm ||
      g.turn_thickness_mm < g.replace_thickness_mm,
  )

  const updateGroup = (code: CriticalityGroupDto['code'], patch: Partial<CriticalityGroupDto>) => {
    setSavedMsg('')
    setGroups((prev) => prev.map((g) => (g.code === code ? { ...g, ...patch } : g)))
  }

  const handleSave = async () => {
    setSaving(true)
    setError('')
    setSavedMsg('')
    try {
      const res = await slurryClient.saveThresholds({ groups, levels })
      setSavedMsg(`Пороги сохранены в базе. Пересчитано труб: ${res.recalculated_pipes}.`)
      await loadData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения порогов.')
    } finally {
      setSaving(false)
    }
  }

  const groupCols: TableColProps<CriticalityGroupDto>[] = [
    {
      name: 'code',
      title: 'Группа',
      width: 75,
      render: (v) => (
        <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
          {String(v)}
        </Tag.StatusTag>
      ),
    },
    { name: 'description', title: 'Применение по Регламенту', width: 250 },
    {
      name: 'emergency_thickness_mm',
      title: 'Аварийная, мм',
      width: 135,
      render: (_, r) => (
        <InputNumber
          size="m"
          wrapperStyle={{ width: '100%' }}
          value={r.emergency_thickness_mm}
          min={0}
          max={25}
          step={0.5}
          precision={1}
          disabled={!canEdit}
          onChange={(v) =>
            updateGroup(r.code, {
              emergency_thickness_mm: typeof v === 'number' ? v : r.emergency_thickness_mm,
            })
          }
        />
      ),
    },
    {
      name: 'replace_thickness_mm',
      title: 'Замена, мм',
      width: 130,
      render: (_, r) => (
        <InputNumber
          size="m"
          wrapperStyle={{ width: '100%' }}
          value={r.replace_thickness_mm}
          min={1}
          max={25}
          step={0.5}
          precision={1}
          disabled={!canEdit}
          onChange={(v) =>
            updateGroup(r.code, {
              replace_thickness_mm: typeof v === 'number' ? v : r.replace_thickness_mm,
            })
          }
        />
      ),
    },
    {
      name: 'turn_thickness_mm',
      title: 'Разворот, мм',
      width: 130,
      render: (_, r) => (
        <InputNumber
          size="m"
          wrapperStyle={{ width: '100%' }}
          value={r.turn_thickness_mm}
          min={1}
          max={25}
          step={0.5}
          precision={1}
          disabled={!canEdit}
          onChange={(v) =>
            updateGroup(r.code, {
              turn_thickness_mm: typeof v === 'number' ? v : r.turn_thickness_mm,
            })
          }
        />
      ),
    },
    {
      name: 'alert_horizon_months',
      title: 'Горизонт N',
      width: 115,
      render: (_, r) => (
        <InputNumber
          size="m"
          wrapperStyle={{ width: '100%' }}
          value={r.alert_horizon_months}
          min={1}
          max={36}
          step={1}
          disabled={!canEdit}
          onChange={(v) =>
            updateGroup(r.code, {
              alert_horizon_months: typeof v === 'number' ? v : r.alert_horizon_months,
            })
          }
        />
      ),
    },
    {
      name: 'non_measurable_period_months',
      title: 'Неизмер., мес.',
      width: 125,
      render: (_, r) => (
        <InputNumber
          size="m"
          wrapperStyle={{ width: '100%' }}
          value={r.non_measurable_period_months}
          min={12}
          max={180}
          step={6}
          disabled={!canEdit}
          onChange={(v) =>
            updateGroup(r.code, {
              non_measurable_period_months:
                typeof v === 'number' ? v : r.non_measurable_period_months,
            })
          }
        />
      ),
    },
  ]

  const levelCols: TableColProps<CriticalityLevelDto>[] = [
    { name: 'sort_order', title: 'Порядок', width: 90 },
    {
      name: 'name',
      title: 'Уровень критичности',
      width: 260,
      render: (_, r) => (
        <Tag.StatusTag
          status={r.color_token as 'error' | 'warning' | 'success' | 'neutral'}
          variant="outline"
          size="m"
          closable={false}
        >
          {r.name}
        </Tag.StatusTag>
      ),
    },
    { name: 'action_label', title: 'Действие ТОиР', width: 220 },
    {
      name: 'margin_upper_bound_mm',
      title: 'Верхняя граница запаса',
      width: 220,
      render: (v) => (v !== null ? `≤ ${Number(v).toFixed(1)} мм` : 'Без ограничения'),
    },
  ]

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      <div className="surface-panel field-stack" style={{ gap: 12 }}>
        <div className="toolbar-row">
          <div className="field-stack" style={{ gap: 2 }}>
            <Typography styleType="title-3" weight="bold">
              Критические толщины: аварийность, замена и разворот
            </Typography>
            <Typography styleType="caption-1">
              Обязательное правило: 0 ≤ Аварийная ≤ Замена ≤ Разворот (по умолчанию Аварийная = Замена − 1 мм)
            </Typography>
          </div>
          {canEdit ? (
            <Button
              htmlType="button"
              styleType="primary"
              size="m"
              disabled={invalidGroups.length > 0 || saving}
              beforeContent={<CheckIconM />}
              onClick={() => void handleSave()}
            >
              {saving ? 'Сохранение...' : 'Сохранить пороги'}
            </Button>
          ) : null}
        </div>

        {invalidGroups.length > 0 ? (
          <InlineMessage
            status="error"
            type="colorful"
            closable={false}
            text={`Ошибка проверки (${invalidGroups.map((g) => g.code).join(', ')}): должно выполняться 0 ≤ Аварийная ≤ Замена ≤ Разворот.`}
          />
        ) : null}

        {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}
        {savedMsg ? (
          <InlineMessage status="success" type="colorful" closable={false} text={savedMsg} />
        ) : null}

        <div className="table-scroll-x">
          <Table<CriticalityGroupDto>
            cols={groupCols}
            data={groups}
            keyName="code"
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
          <Table<CriticalityLevelDto>
            cols={levelCols}
            data={levels}
            keyName="code"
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
