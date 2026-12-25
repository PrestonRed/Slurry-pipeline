import React, { useEffect, useState } from 'react'
import {
  Button,
  Checkbox,
  InlineMessage,
  Input,
  InputNumber,
  Selector,
  Tag,
  Tooltip,
  Typography,
} from 'svs-react-ui'
import { CheckIconM } from 'svs-react-ui/icons'
import type { PipePassportDto } from '@domain/types'
import { slurryClient } from '@/shared/api/slurryClient'

interface PipeAttributesFormProps {
  passport: PipePassportDto
  canEdit: boolean
  onUpdated: (next: PipePassportDto) => Promise<void> | void
}

export const PipeAttributesForm: React.FC<PipeAttributesFormProps> = ({
  passport,
  canEdit,
  onUpdated,
}) => {
  const { pipe } = passport
  const [pvName, setPvName] = useState(pipe.pipeline_name)
  const [lineName, setLineName] = useState(pipe.line_name)
  const [picketName, setPicketName] = useState(pipe.picket_name)
  const [label, setLabel] = useState(pipe.label)
  const [groupCode, setGroupCode] = useState<'К-1' | 'К-2' | 'К-3'>(pipe.group_code)
  const [lengthM, setLengthM] = useState<number | null>(pipe.length_m)
  const [latitude, setLatitude] = useState(pipe.latitude ?? '')
  const [longitude, setLongitude] = useState(pipe.longitude ?? '')
  const [customPeriod, setCustomPeriod] = useState<number | null>(pipe.custom_period_months)
  const [isCorner, setIsCorner] = useState(pipe.is_corner)
  const [isCrossing, setIsCrossing] = useState(pipe.is_crossing)
  const [isBandage, setIsBandage] = useState(pipe.is_bandage)
  const [isMeasurable, setIsMeasurable] = useState(pipe.is_measurable)
  const [newRepair, setNewRepair] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setPvName(pipe.pipeline_name)
    setLineName(pipe.line_name)
    setPicketName(pipe.picket_name)
    setLabel(pipe.label)
    setGroupCode(pipe.group_code)
    setLengthM(pipe.length_m)
    setLatitude(pipe.latitude ?? '')
    setLongitude(pipe.longitude ?? '')
    setCustomPeriod(pipe.custom_period_months)
    setIsCorner(pipe.is_corner)
    setIsCrossing(pipe.is_crossing)
    setIsBandage(pipe.is_bandage)
    setIsMeasurable(pipe.is_measurable)
    setNewRepair('')
    setSavedMsg('')
    setError('')
  }, [pipe])

  const handleSave = async () => {
    if (!pvName.trim() || !lineName.trim() || !picketName.trim() || !label.trim()) {
      setError('Заполните обязательные поля: Пульповод, Линия, Пикет и Обозначение трубы.')
      return
    }
    setSaving(true)
    setError('')
    setSavedMsg('')
    try {
      const updated = await slurryClient.updatePipe({
        pipe_id: pipe.id,
        pv_name: pvName.trim(),
        line_name: lineName.trim(),
        picket_name: picketName.trim(),
        label: label.trim(),
        group_code: groupCode,
        length_m: lengthM,
        latitude: latitude.trim() || null,
        longitude: longitude.trim() || null,
        custom_period_months: !isMeasurable && !isBandage ? customPeriod : null,
        is_corner: isCorner,
        is_crossing: isCrossing,
        is_bandage: isBandage,
        is_measurable: isBandage ? false : isMeasurable,
        add_repair_raw: newRepair.trim() || undefined,
      })
      setNewRepair('')
      setSavedMsg('Атрибуты трубы сохранены и расчёт обновлён.')
      await onUpdated(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения атрибутов.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="field-stack" style={{ gap: 14 }}>
      {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}
      {savedMsg ? (
        <InlineMessage status="success" type="colorful" closable={false} text={savedMsg} />
      ) : null}

      <div className="modal-form-section">
        <span className="modal-form-section__title">Расположение и идентификация</span>
        <div className="modal-grid-2">
          <div className="modal-field">
            <span className="modal-field__label">Пульповод *</span>
            <Input
              size="m"
              wrapperStyle={{ width: '100%' }}
              value={pvName}
              disabled={!canEdit}
              onChange={(e) => setPvName(e.target.value)}
            />
          </div>
          <div className="modal-field">
            <span className="modal-field__label">Линия *</span>
            <Input
              size="m"
              wrapperStyle={{ width: '100%' }}
              value={lineName}
              disabled={!canEdit}
              onChange={(e) => setLineName(e.target.value)}
            />
          </div>
          <div className="modal-field">
            <span className="modal-field__label">Пикет *</span>
            <Input
              size="m"
              wrapperStyle={{ width: '100%' }}
              value={picketName}
              disabled={!canEdit}
              onChange={(e) => setPicketName(e.target.value)}
            />
          </div>
          <div className="modal-field">
            <span className="modal-field__label">Обозначение трубы *</span>
            <Input
              size="m"
              wrapperStyle={{ width: '100%' }}
              value={label}
              disabled={!canEdit}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="modal-form-section">
        <span className="modal-form-section__title">Технические характеристики и координаты</span>
        <div className="modal-grid-2">
          <div className="modal-field">
            <span className="modal-field__label">Группа критичности</span>
            <Selector
              size="m"
              width="100%"
              value={groupCode}
              disabled={!canEdit}
              items={[
                { label: 'К-1', value: 'К-1' },
                { label: 'К-2', value: 'К-2' },
                { label: 'К-3', value: 'К-3' },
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
              min={0.01}
              max={500}
              step={0.1}
              precision={2}
              disabled={!canEdit}
              onChange={(v) => setLengthM(typeof v === 'number' ? v : null)}
            />
          </div>
          <div className="modal-field">
            <span className="modal-field__label">Широта</span>
            <Input
              size="m"
              wrapperStyle={{ width: '100%' }}
              value={latitude}
              placeholder="64.64600"
              disabled={!canEdit}
              onChange={(e) => setLatitude(e.target.value)}
            />
          </div>
          <div className="modal-field">
            <span className="modal-field__label">Долгота</span>
            <Input
              size="m"
              wrapperStyle={{ width: '100%' }}
              value={longitude}
              placeholder="030.74200"
              disabled={!canEdit}
              onChange={(e) => setLongitude(e.target.value)}
            />
          </div>
        </div>

        <div className="flags-wrap" style={{ paddingTop: 4, gap: 14 }}>
          <Checkbox checked={isCorner} disabled={!canEdit} onChange={(c) => setIsCorner(c)}>
            Угловая
          </Checkbox>
          <Checkbox checked={isCrossing} disabled={!canEdit} onChange={(c) => setIsCrossing(c)}>
            Переезд
          </Checkbox>
          <Checkbox checked={isBandage} disabled={!canEdit} onChange={(c) => setIsBandage(c)}>
            Бандаж
          </Checkbox>
          <Checkbox
            checked={isMeasurable}
            disabled={!canEdit || isBandage}
            onChange={(c) => setIsMeasurable(c)}
          >
            Возможен замер УЗТ
          </Checkbox>
        </div>

        {!isMeasurable && !isBandage ? (
          <div className="modal-field" style={{ maxWidth: 260 }}>
            <span className="modal-field__label">Индивидуальная периодичность замены, мес.</span>
            <InputNumber
              size="m"
              wrapperStyle={{ width: '100%' }}
              value={customPeriod}
              min={6}
              max={240}
              step={6}
              disabled={!canEdit}
              onChange={(v) => setCustomPeriod(typeof v === 'number' ? v : null)}
            />
          </div>
        ) : null}
      </div>

      <div className="modal-form-section">
        <div className="toolbar-row">
          <Tooltip
            placement="top"
            appendToBody
            title="Обозначения событий"
            content="М — монтаж / замена трубы (сбрасывает историю износа); Р — разворот на 180°; Р/П — разворот/перекладка."
          >
            <span className="modal-form-section__title" style={{ cursor: 'help' }}>
              История замен и разворотов (М / Р) ⓘ
            </span>
          </Tooltip>
        </div>
        <div className="flags-wrap">
          {passport.repairs.length === 0 ? (
            <Typography styleType="caption-1">Записи отсутствуют</Typography>
          ) : (
            passport.repairs.map((r) => (
              <Tag.StatusTag
                key={r.id}
                status={r.repair_type === 'М' ? 'success' : r.repair_type === 'Р' ? 'warning' : 'neutral'}
                variant="outline"
                size="s"
                closable={false}
              >
                {r.raw_date_label}
              </Tag.StatusTag>
            ))
          )}
        </div>
        {canEdit ? (
          <div className="modal-field">
            <span className="modal-field__label">Добавить событие (например: 12.2026 М или 06.2026 Р)</span>
            <Input
              size="m"
              wrapperStyle={{ width: '100%' }}
              value={newRepair}
              placeholder="ММ.ГГГГ М  или  ММ.ГГГГ Р"
              onChange={(e) => setNewRepair(e.target.value)}
            />
          </div>
        ) : null}
      </div>

      {canEdit ? (
        <div className="toolbar-group" style={{ justifyContent: 'flex-end' }}>
          <Button
            htmlType="button"
            styleType="primary"
            size="m"
            disabled={saving}
            beforeContent={<CheckIconM />}
            onClick={() => void handleSave()}
          >
            {saving ? 'Сохранение...' : 'Сохранить атрибуты и пересчитать'}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
