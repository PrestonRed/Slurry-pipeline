import React, { useEffect, useState } from 'react'
import { Button, Checkbox, InlineMessage, Input, InputNumber, Modal, Selector } from 'svs-react-ui'
import type { PipeSummaryDto } from '@domain/types'

interface HierarchyObjectModalProps {
  open: boolean
  mode: 'add' | 'edit'
  defaultLevel: 'pv' | 'line' | 'picket' | 'pipe'
  preset?: { pv?: string; line?: string; picket?: string }
  editingPipe?: PipeSummaryDto | null
  onClose: () => void
  onSubmitAdd: (input: {
    pv_name: string
    line_name: string
    picket_name: string
    pipe_label: string
    group_code: 'К-1' | 'К-2' | 'К-3'
    length_m: number | null
    init_thickness_mm?: number | null
    is_corner: boolean
    is_crossing: boolean
    is_bandage: boolean
    is_measurable: boolean
    initial_repair?: string
  }) => Promise<void>
  onSubmitEdit: (input: {
    pipe_id: number
    pv_name: string
    line_name: string
    picket_name: string
    label: string
    group_code: 'К-1' | 'К-2' | 'К-3'
    length_m: number | null
    is_corner: boolean
    is_crossing: boolean
    is_bandage: boolean
    is_measurable: boolean
    add_repair_raw?: string
  }) => Promise<void>
}

export const HierarchyObjectModal: React.FC<HierarchyObjectModalProps> = ({
  open,
  mode,
  defaultLevel,
  preset,
  editingPipe,
  onClose,
  onSubmitAdd,
  onSubmitEdit,
}) => {
  const [level, setLevel] = useState<'pv' | 'line' | 'picket' | 'pipe'>(defaultLevel)
  const [pv, setPv] = useState(preset?.pv ?? 'ПВ 1')
  const [line, setLine] = useState(preset?.line ?? 'Линия 1')
  const [picket, setPicket] = useState(preset?.picket ?? 'ПК 2')
  const [label, setLabel] = useState('1,2,2')
  const [group, setGroup] = useState<'К-1' | 'К-2' | 'К-3'>('К-1')
  const [lengthM, setLengthM] = useState<number | null>(11.2)
  const [initThickness, setInitThickness] = useState<number | null>(8.6)
  const [isCorner, setIsCorner] = useState(false)
  const [isCrossing, setIsCrossing] = useState(false)
  const [isBandage, setIsBandage] = useState(false)
  const [isMeasurable, setIsMeasurable] = useState(true)
  const [newRepair, setNewRepair] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setError('')
    setNewRepair('')
    if (mode === 'edit' && editingPipe) {
      setLevel('pipe')
      setPv(editingPipe.pipeline_name)
      setLine(editingPipe.line_name)
      setPicket(editingPipe.picket_name)
      setLabel(editingPipe.label)
      setGroup(editingPipe.group_code)
      setLengthM(editingPipe.length_m)
      setInitThickness(editingPipe.status.min_thickness_mm)
      setIsCorner(editingPipe.is_corner)
      setIsCrossing(editingPipe.is_crossing)
      setIsBandage(editingPipe.is_bandage)
      setIsMeasurable(editingPipe.is_measurable)
    } else {
      setLevel(defaultLevel)
      setPv(preset?.pv ?? (defaultLevel === 'pv' ? 'ПВ 3' : 'ПВ 1'))
      setLine(preset?.line ?? (defaultLevel === 'line' ? 'Линия 2' : 'Линия 1'))
      setPicket(preset?.picket ?? (defaultLevel === 'picket' ? 'ПК 3' : 'ПК 2'))
      setLabel(defaultLevel === 'pv' ? '3,0,1' : defaultLevel === 'picket' ? '1,3,1' : '1,2,2')
      setGroup('К-1')
      setLengthM(11.2)
      setInitThickness(8.6)
      setIsCorner(false)
      setIsCrossing(false)
      setIsBandage(false)
      setIsMeasurable(true)
    }
  }, [open, mode, defaultLevel, preset, editingPipe])

  const handleSave = async () => {
    if (!pv.trim() || !line.trim() || !picket.trim() || !label.trim()) {
      setError('Заполните обязательные поля: Пульповод, Линия, Пикет и Обозначение трубы.')
      return
    }
    setSaving(true)
    setError('')
    try {
      if (mode === 'edit' && editingPipe) {
        await onSubmitEdit({
          pipe_id: editingPipe.id,
          pv_name: pv.trim(),
          line_name: line.trim(),
          picket_name: picket.trim(),
          label: label.trim(),
          group_code: group,
          length_m: lengthM,
          is_corner: isCorner,
          is_crossing: isCrossing,
          is_bandage: isBandage,
          is_measurable: isBandage ? false : isMeasurable,
          add_repair_raw: newRepair.trim() || undefined,
        })
      } else {
        await onSubmitAdd({
          pv_name: pv.trim(),
          line_name: line.trim(),
          picket_name: picket.trim(),
          pipe_label: label.trim(),
          group_code: group,
          length_m: lengthM,
          init_thickness_mm: isBandage || !isMeasurable ? null : initThickness,
          is_corner: isCorner,
          is_crossing: isCrossing,
          is_bandage: isBandage,
          is_measurable: isBandage ? false : isMeasurable,
          initial_repair: newRepair.trim() || undefined,
        })
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения.')
    } finally {
      setSaving(false)
    }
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
          <Button htmlType="button" styleType="primary" size="m" disabled={saving} onClick={() => void handleSave()}>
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
                  setPicket('ПК 3')
                  setLabel('1,3,1')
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
              <Input size="m" wrapperStyle={{ width: '100%' }} value={pv} onChange={(e) => setPv(e.target.value)} />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Линия *</span>
              <Input size="m" wrapperStyle={{ width: '100%' }} value={line} onChange={(e) => setLine(e.target.value)} />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Пикет *</span>
              <Input size="m" wrapperStyle={{ width: '100%' }} value={picket} onChange={(e) => setPicket(e.target.value)} />
            </div>
            <div className="modal-field">
              <span className="modal-field__label">Обозначение трубы *</span>
              <Input size="m" wrapperStyle={{ width: '100%' }} value={label} onChange={(e) => setLabel(e.target.value)} />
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
                max={200}
                step={0.1}
                precision={2}
                onChange={(v) => setLengthM(typeof v === 'number' ? v : null)}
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
                  max={40}
                  step={0.1}
                  precision={1}
                  onChange={(v) => setInitThickness(typeof v === 'number' ? v : null)}
                />
              </div>
            ) : null}
            <div className="modal-field">
              <span className="modal-field__label">Запись в историю замен и разворотов (М / Р)</span>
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
            <Checkbox checked={isCorner} onChange={(c) => setIsCorner(c)}>Угловая</Checkbox>
            <Checkbox checked={isCrossing} onChange={(c) => setIsCrossing(c)}>Переезд</Checkbox>
            <Checkbox checked={isBandage} onChange={(c) => setIsBandage(c)}>Бандаж</Checkbox>
            <Checkbox checked={isMeasurable} disabled={isBandage} onChange={(c) => setIsMeasurable(c)}>
              Возможен замер УЗТ
            </Checkbox>
          </div>
        </div>

        {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}
      </div>
    </Modal>
  )
}
