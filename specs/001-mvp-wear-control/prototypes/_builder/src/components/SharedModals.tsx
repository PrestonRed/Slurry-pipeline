import React, { useEffect, useState } from 'react'
import {
  Button,
  Checkbox,
  InlineMessage,
  InputNumber,
  Modal,
  Table,
  Tag,
  TextArea,
  Typography,
  Upload,
} from 'svs-react-ui'
import type { TableColProps } from 'svs-react-ui'
import type { PipeRecord } from '../data/mockPipes'

interface EditPointModalProps {
  open: boolean
  pipe: PipeRecord | null
  pointIndex: number | null
  onClose: () => void
  onSave: (pipeId: string, pointIndex: number, value: number | null, reason: string) => void
}

export const EditPointModal: React.FC<EditPointModalProps> = ({
  open,
  pipe,
  pointIndex,
  onClose,
  onSave,
}) => {
  const [val, setVal] = useState<number | null>(null)
  const [noAccess, setNoAccess] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!pipe || pointIndex === null) return
    const current = pipe.points[pointIndex]
    setNoAccess(current === null)
    setVal(current)
    setReason(pipe.editReasons[pointIndex] ?? '')
    setError('')
  }, [pipe, pointIndex, open])

  const handleSave = () => {
    if (!pipe || pointIndex === null) return
    if (!reason.trim()) {
      setError('Укажите причину корректировки — это обязательное поле.')
      return
    }
    onSave(pipe.id, pointIndex, noAccess ? null : val, reason.trim())
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={pipe && pointIndex !== null ? `Корректировка точки Т.${pointIndex + 1} — труба ${pipe.label}` : 'Корректировка'}
      width={500}
      footer={
        <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
          <Button htmlType="button" styleType="secondary" size="m" onClick={onClose}>
            Отмена
          </Button>
          <Button htmlType="button" styleType="primary" size="m" onClick={handleSave}>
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
        <div className="field-stack">
          <Typography styleType="caption-1" weight="semibold">
            Толщина стенки, мм
          </Typography>
          <InputNumber
            size="m"
            wrapperStyle={{ width: '100%' }}
            value={noAccess ? null : val}
            min={0}
            max={40}
            step={0.1}
            precision={1}
            disabled={noAccess}
            onChange={(next) => setVal(typeof next === 'number' ? next : null)}
          />
        </div>
        <Checkbox checked={noAccess} onChange={(checked) => setNoAccess(checked)}>
          Отметить точку как «Нет доступа»
        </Checkbox>
        <div className="field-stack">
          <Typography styleType="caption-1" weight="semibold">
            Причина корректировки (обязательно) *
          </Typography>
          <TextArea
            value={reason}
            placeholder="Например: опечатка подрядчика в акте толщинометрии №42"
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

interface UploadReportRow {
  id: string
  sheet: string
  pv: string
  total: number
  loaded: number
  skipped: string
  status: string
}

const UPLOAD_ROWS: UploadReportRow[] = [
  { id: '1', sheet: 'ПВ1', pv: 'ПВ 1', total: 1281, loaded: 1279, skipped: '2 (нет даты замера)', status: 'partial' },
  { id: '2', sheet: 'ПВ № 12', pv: '—', total: 0, loaded: 0, skipped: 'Лист пропущен (пустой)', status: 'skipped' },
]

const UPLOAD_COLS: TableColProps<UploadReportRow>[] = [
  { name: 'sheet', title: 'Лист', width: 100 },
  { name: 'pv', title: 'ПВ', width: 90 },
  { name: 'total', title: 'Строк', width: 70 },
  { name: 'loaded', title: 'Загружено', width: 95 },
  {
    name: 'skipped',
    title: 'Комментарий',
    render: (val) => <span>{String(val)}</span>,
  },
]

interface ExcelUploadModalProps {
  open: boolean
  onClose: () => void
}

export const ExcelUploadModal: React.FC<ExcelUploadModalProps> = ({ open, onClose }) => {
  const [loaded, setLoaded] = useState(false)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Загрузка замеров из Excel (FR-6 / CR-3 / CR-4)"
      width={660}
      footer={
        <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
          <Button htmlType="button" styleType="secondary" size="m" onClick={onClose}>
            Закрыть
          </Button>
          <Button htmlType="button" styleType="primary" size="m" onClick={() => setLoaded(true)}>
            Симулировать загрузку файла
          </Button>
        </div>
      }
    >
      <div className="field-stack" style={{ gap: 14 }}>
        <div className="toolbar-row">
          <Upload
            uploaderSize="m"
            styleType="primary"
            accept=".xlsx"
            onChange={() => setLoaded(true)}
          >
            Выбрать .xlsx файл (до 100 МБ)
          </Upload>
          <Tag.StatusTag status="neutral" variant="outline" size="m" closable={false}>
            8–44 точек · Автораскрытие объединённых ячеек
          </Tag.StatusTag>
        </div>

        {loaded ? (
          <div className="field-stack" style={{ gap: 10 }}>
            <InlineMessage
              status="info"
              type="colorful"
              closable={false}
              text="Статус: partial · Файл: Замеры_ПВ1_2025.xlsx · Пересчитано труб: 12"
            />
            <Table<UploadReportRow>
              cols={UPLOAD_COLS}
              data={UPLOAD_ROWS}
              keyName="id"
              hiddenHeader
              hiddenFooter
              size="s"
              width="100%"
            />
            <InlineMessage
              status="error"
              type="colorful"
              closable={false}
              text="Отклонения факта от прогноза (CR-4): труба 1,0,1 (Т.4: прогноз 6,7 мм, факт 4,8 мм, Δ = −1,9 мм — износ быстрее прогноза)."
            />
            <InlineMessage
              status="warning"
              type="colorful"
              closable={false}
              text="Перезаписанные ручные правки (CR-3): труба 1,0,2 (19.08.2025, Т.2: ручная правка 5,9 мм заменена значением из Excel 5,7 мм)."
            />
          </div>
        ) : (
          <InlineMessage
            status="info"
            type="default"
            closable={false}
            text="Нажмите «Выбрать .xlsx файл» или «Симулировать загрузку файла», чтобы увидеть отчёт загрузки по контракту 5.3 с блоками CR-3 и CR-4."
          />
        )}
      </div>
    </Modal>
  )
}
