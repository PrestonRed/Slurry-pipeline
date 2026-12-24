import React, { useEffect, useState } from 'react'
import { Button, Checkbox, InlineMessage, InputNumber, Modal, TextArea } from 'svs-react-ui'
import type { MeasurementPointDto } from '@domain/types'

interface EditPointModalProps {
  open: boolean
  pipeLabel: string
  point: MeasurementPointDto | null
  saving: boolean
  onClose: () => void
  onSave: (thicknessMm: number | null, reason: string) => Promise<void>
}

export const EditPointModal: React.FC<EditPointModalProps> = ({
  open,
  pipeLabel,
  point,
  saving,
  onClose,
  onSave,
}) => {
  const [val, setVal] = useState<number | null>(null)
  const [noAccess, setNoAccess] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !point) return
    setNoAccess(point.thickness_mm === null)
    setVal(point.thickness_mm)
    setReason(point.edit_reason ?? '')
    setError('')
  }, [open, point])

  const handleSubmit = async () => {
    if (!reason.trim()) {
      setError('Укажите причину корректировки — это обязательное поле.')
      return
    }
    try {
      await onSave(noAccess ? null : val, reason.trim())
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={point ? `Корректировка точки Т.${point.point_index} — труба ${pipeLabel}` : 'Корректировка'}
      width={520}
      footer={
        <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
          <Button htmlType="button" styleType="secondary" size="m" onClick={onClose}>
            Отмена
          </Button>
          <Button htmlType="button" styleType="primary" size="m" disabled={saving} onClick={() => void handleSubmit()}>
            Сохранить и пересчитать
          </Button>
        </div>
      }
    >
      <div className="field-stack" style={{ gap: 12 }}>
        <InlineMessage
          status="info"
          type="colorful"
          closable={false}
          text="Исходное значение из Excel сохранится неизменно. После сохранения статус трубы пересчитается автоматически."
        />
        <div className="modal-field">
          <span className="modal-field__label">Толщина стенки, мм</span>
          <InputNumber
            size="m"
            wrapperStyle={{ width: '100%' }}
            value={noAccess ? null : val}
            min={0}
            max={100}
            step={0.1}
            precision={2}
            disabled={noAccess}
            onChange={(next) => setVal(typeof next === 'number' ? next : null)}
          />
        </div>
        <Checkbox checked={noAccess} onChange={(c) => setNoAccess(c)}>
          Отметить точку как «Нет доступа»
        </Checkbox>
        <div className="modal-field">
          <span className="modal-field__label">Причина корректировки (обязательно) *</span>
          <TextArea
            value={reason}
            placeholder="Например: опечатка в акте толщинометрии №42"
            invalid={Boolean(error)}
            onChange={(e) => {
              setReason(e.target.value)
              if (error) setError('')
            }}
          />
        </div>
        {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}
      </div>
    </Modal>
  )
}
