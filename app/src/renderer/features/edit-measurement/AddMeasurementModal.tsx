import React, { useEffect, useState } from 'react'
import { Button, Checkbox, InlineMessage, Input, InputNumber, Modal } from 'svs-react-ui'

interface AddMeasurementModalProps {
  open: boolean
  pipeLabel: string
  defaultPointsCount: number
  saving: boolean
  onClose: () => void
  onSave: (input: {
    measured_at: string
    points: (number | null)[]
    protect_from_import: boolean
    reason?: string
  }) => Promise<void>
}

export const AddMeasurementModal: React.FC<AddMeasurementModalProps> = ({
  open,
  pipeLabel,
  defaultPointsCount,
  saving,
  onClose,
  onSave,
}) => {
  const [measuredAt, setMeasuredAt] = useState(() => new Date().toISOString().slice(0, 10))
  const [points, setPoints] = useState<(number | null)[]>([])
  const [protect, setProtect] = useState(true)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    const count = Math.max(8, Math.min(16, defaultPointsCount || 8))
    setMeasuredAt(new Date().toISOString().slice(0, 10))
    setPoints(Array.from({ length: count }, () => 9.5))
    setProtect(true)
    setReason('')
    setError('')
  }, [open, defaultPointsCount])

  const handleSubmit = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(measuredAt.trim())) {
      setError('Введите дату в формате ГГГГ-ММ-ДД (например, 2026-12-10).')
      return
    }
    try {
      await onSave({
        measured_at: measuredAt.trim(),
        points,
        protect_from_import: protect,
        reason: reason.trim() || undefined,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить замер.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Новый замер вручную — труба ${pipeLabel}`}
      width={660}
      footer={
        <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
          <Button htmlType="button" styleType="secondary" size="m" onClick={onClose}>
            Отмена
          </Button>
          <Button htmlType="button" styleType="primary" size="m" disabled={saving} onClick={() => void handleSubmit()}>
            Сохранить замер
          </Button>
        </div>
      }
    >
      <div className="field-stack" style={{ gap: 14 }}>
        <div className="modal-grid-2">
          <div className="modal-field">
            <span className="modal-field__label">Дата замера (ГГГГ-ММ-ДД) *</span>
            <Input
              size="m"
              wrapperStyle={{ width: '100%' }}
              value={measuredAt}
              onChange={(e) => setMeasuredAt(e.target.value)}
            />
          </div>
          <div className="modal-field">
            <span className="modal-field__label">Комментарий / номер акта</span>
            <Input
              size="m"
              wrapperStyle={{ width: '100%' }}
              value={reason}
              placeholder="Акт внеплановой толщинометрии"
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>

        <div className="modal-form-section">
          <span className="modal-form-section__title">Толщины по точкам (оставьте пустым для «Нет доступа»)</span>
          <div className="modal-grid-2">
            {points.map((val, idx) => (
              <div key={idx} className="modal-field">
                <span className="modal-field__label">Точка Т.{idx + 1}, мм</span>
                <InputNumber
                  size="m"
                  wrapperStyle={{ width: '100%' }}
                  value={val}
                  min={0}
                  max={100}
                  step={0.1}
                  precision={2}
                  onChange={(next) =>
                    setPoints((prev) =>
                      prev.map((p, i) => (i === idx ? (typeof next === 'number' ? next : null) : p)),
                    )
                  }
                />
              </div>
            ))}
          </div>
        </div>

        <Checkbox checked={protect} onChange={(c) => setProtect(c)}>
          Защитить этот замер от перезаписи при повторном импорте Excel
        </Checkbox>

        {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}
      </div>
    </Modal>
  )
}
