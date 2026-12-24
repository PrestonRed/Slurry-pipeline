import React, { useCallback, useEffect, useState } from 'react'
import {
  Button,
  Checkbox,
  InlineMessage,
  Modal,
  Steps,
  Table,
  Tag,
  Typography,
} from 'svs-react-ui'
import type { TableColProps } from 'svs-react-ui'
import { UploadIconM } from 'svs-react-ui/icons'
import type {
  SkippedRowReportDto,
  UploadLogSummaryDto,
  UploadReportDto,
  UploadSheetReportDto,
} from '@domain/types'
import { slurryClient } from '@/shared/api/slurryClient'
import { formatDateTimeRu } from '@/shared/lib/format'

export const ExcelUploadPage: React.FC<{ canEdit: boolean }> = ({ canEdit }) => {
  const [selectedFile, setSelectedFile] = useState<{
    file_path: string
    file_name: string
    file_size_bytes: number
  } | null>(null)
  const [overwriteManual, setOverwriteManual] = useState(true)
  const [autoCreatePipelines, setAutoCreatePipelines] = useState(true)
  const [step, setStep] = useState(0)
  const [importing, setImporting] = useState(false)
  const [report, setReport] = useState<UploadReportDto | null>(null)
  const [logs, setLogs] = useState<UploadLogSummaryDto[]>([])
  const [detailModal, setDetailModal] = useState<UploadReportDto | null>(null)
  const [error, setError] = useState('')

  const loadLogs = useCallback(async () => {
    try {
      const list = await slurryClient.getUploadLogs()
      setLogs(list)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить журнал.')
    }
  }, [])

  useEffect(() => {
    void loadLogs()
  }, [loadLogs])

  const handlePickFile = async () => {
    setError('')
    try {
      const res = await slurryClient.pickExcelFile()
      if (!res.canceled && res.file_path && res.file_name) {
        setSelectedFile({
          file_path: res.file_path,
          file_name: res.file_name,
          file_size_bytes: res.file_size_bytes ?? 0,
        })
        setStep(1)
        setReport(null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка выбора файла.')
    }
  }

  const handleRunImport = async () => {
    if (!selectedFile) return
    setImporting(true)
    setError('')
    try {
      const res = await slurryClient.runExcelImport({
        file_path: selectedFile.file_path,
        overwrite_manual: overwriteManual,
        auto_create_pipelines: autoCreatePipelines,
      })
      setReport(res)
      setStep(2)
      await loadLogs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки файла Excel.')
    } finally {
      setImporting(false)
    }
  }

  const logCols: TableColProps<UploadLogSummaryDto>[] = [
    { name: 'uploaded_at', title: 'Дата', width: 135, render: (v) => formatDateTimeRu(String(v)) },
    {
      name: 'file_name',
      title: 'Файл Excel',
      width: 230,
      render: (v) => (
        <Typography styleType="body-2" weight="semibold">
          {String(v)}
        </Typography>
      ),
    },
    { name: 'uploaded_by', title: 'Загрузил', width: 150 },
    {
      name: 'sheets_processed',
      title: 'Листы',
      width: 130,
      render: (_, r) => `${r.sheets_processed} загр. / ${r.sheets_skipped} проп.`,
    },
    { name: 'rows_loaded', title: 'Строк', width: 75 },
    {
      name: 'deviations_count',
      title: 'Отклонения',
      width: 95,
      render: (v) =>
        Number(v) > 0 ? (
          <Tag.StatusTag status="error" variant="outline" size="s" closable={false}>
            {String(v)} откл.
          </Tag.StatusTag>
        ) : (
          <Tag.StatusTag status="success" variant="outline" size="s" closable={false}>
            0
          </Tag.StatusTag>
        ),
    },
    {
      name: 'status',
      title: 'Статус',
      width: 105,
      render: (v) => (
        <Tag.StatusTag
          status={v === 'success' ? 'success' : v === 'partial' ? 'warning' : 'error'}
          variant="outline"
          size="s"
          closable={false}
        >
          {v === 'success' ? 'Успешно' : v === 'partial' ? 'Частично' : 'Ошибка'}
        </Tag.StatusTag>
      ),
    },
    {
      name: 'id',
      title: 'Отчёт',
      width: 95,
      render: (_, r) => (
        <Button
          htmlType="button"
          styleType="link"
          size="s"
          onClick={async () => {
            const detail = await slurryClient.getUploadLogDetail(r.id)
            if (detail) setDetailModal(detail)
          }}
        >
          Открыть
        </Button>
      ),
    },
  ]

  const sheetCols: TableColProps<UploadSheetReportDto>[] = [
    { name: 'sheet_name', title: 'Лист', width: 150 },
    { name: 'pipeline_name', title: 'Пульповод', width: 170, render: (v) => String(v ?? '—') },
    { name: 'rows_loaded', title: 'Загружено', width: 95 },
    { name: 'rows_skipped', title: 'Пропущено', width: 95 },
    { name: 'reason', title: 'Результат' },
  ]

  const skippedCols: TableColProps<SkippedRowReportDto>[] = [
    { name: 'sheet_name', title: 'Лист', width: 110 },
    { name: 'row_number', title: 'Строка', width: 75 },
    { name: 'reason', title: 'Причина', width: 220 },
    { name: 'raw_text', title: 'Исходные данные' },
  ]

  const renderReportContent = (rep: UploadReportDto) => (
    <div className="field-stack" style={{ gap: 12 }}>
      <InlineMessage
        status={rep.status === 'failed' ? 'error' : rep.status === 'partial' ? 'warning' : 'success'}
        type="colorful"
        closable={false}
        text={`Файл «${rep.file_name}»: листов обработано ${rep.sheets_processed} (пропущено ${rep.sheets_skipped}), строк загружено ${rep.rows_loaded} (пропущено ${rep.rows_skipped}).`}
      />

      {rep.deviations.length > 0 ? (
        <InlineMessage
          status="error"
          type="colorful"
          closable={false}
          text={`Отклонения от прогноза (${rep.deviations.length}): ${rep.deviations
            .slice(0, 3)
            .map(
              (d) =>
                `${d.pipeline_name} / труба ${d.pipe_label} Т.${d.point_index} (прогноз ${d.forecast_mm} мм → факт ${d.actual_mm} мм, Δ ${d.deviation_mm > 0 ? '+' : ''}${d.deviation_mm} мм)`,
            )
            .join('; ')}`}
        />
      ) : null}

      {rep.overwritten_edits.length > 0 ? (
        <InlineMessage
          status="warning"
          type="colorful"
          closable={false}
          text={`Ручные корректировки (${rep.overwritten_edits.length}): ${rep.overwritten_edits
            .slice(0, 3)
            .map(
              (e) =>
                `труба ${e.pipe_label} (${e.measured_at}) — ${
                  e.protected_kept ? 'защищена от перезаписи' : `Т.${e.point_index} перезаписана`
                }`,
            )
            .join('; ')}`}
        />
      ) : null}

      <div className="table-scroll-x">
        <Table<UploadSheetReportDto>
          cols={sheetCols}
          data={rep.sheets}
          keyName="sheet_name"
          hiddenHeader
          hiddenFooter
          size="s"
          width="100%"
        />
      </div>

      {rep.skipped_rows.length > 0 ? (
        <div className="field-stack" style={{ gap: 6 }}>
          <Typography styleType="caption-1" weight="semibold">
            Пропущенные строки ({rep.skipped_rows.length})
          </Typography>
          <div className="table-scroll-x">
            <Table<SkippedRowReportDto>
              cols={skippedCols}
              data={rep.skipped_rows.slice(0, 20)}
              keyName="row_number"
              hiddenHeader
              hiddenFooter
              size="s"
              width="100%"
            />
          </div>
        </div>
      ) : null}
    </div>
  )

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      {!canEdit ? (
        <InlineMessage
          status="warning"
          type="colorful"
          closable={false}
          text="Режим «Просмотр»: загрузка файлов Excel отключена. Доступен только просмотр журнала."
        />
      ) : null}

      {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}

      <div className="surface-panel field-stack" style={{ gap: 16 }}>
        <div className="toolbar-row">
          <div>
            <Typography styleType="title-3" weight="bold">
              Импорт замеров из Excel
            </Typography>
            <Typography styleType="caption-1">
              Поддержка цеховых таблиц .xlsx до 100 МБ: объединённые ячейки, 8–44 точек, спецстроки «Бандаж», «УГОЛ», «переезд»
            </Typography>
          </div>
          <Tag.StatusTag status="neutral" variant="outline" size="m" closable={false}>
            Формат .xlsx · до 100 МБ
          </Tag.StatusTag>
        </div>

        <Steps itemsCount={3} currentItem={step + 1} onStepClick={() => undefined} />
        <div className="flags-wrap">
          <Tag.StatusTag status={step >= 0 ? 'edited' : 'neutral'} variant="outline" size="s" closable={false}>
            1. Выбор файла .xlsx
          </Tag.StatusTag>
          <Tag.StatusTag status={step >= 1 ? 'edited' : 'neutral'} variant="outline" size="s" closable={false}>
            2. Разбор листов и объединённых ячеек
          </Tag.StatusTag>
          <Tag.StatusTag status={step >= 2 ? 'success' : 'neutral'} variant="outline" size="s" closable={false}>
            3. Пересчёт состояния и отчёт
          </Tag.StatusTag>
        </div>

        {canEdit ? (
          <div className="toolbar-row">
            <div className="toolbar-group">
              <Button
                htmlType="button"
                styleType="secondary"
                size="m"
                beforeContent={<UploadIconM />}
                onClick={() => void handlePickFile()}
              >
                Выбрать файл .xlsx
              </Button>
              <Button
                htmlType="button"
                styleType="primary"
                size="m"
                disabled={!selectedFile || importing}
                onClick={() => void handleRunImport()}
              >
                {importing ? 'Загрузка и пересчёт...' : 'Загрузить в базу'}
              </Button>
            </div>
            <div className="toolbar-group">
              <Checkbox checked={overwriteManual} onChange={(c) => setOverwriteManual(c)}>
                Перезаписывать ручные правки на ту же дату
              </Checkbox>
              <Checkbox checked={autoCreatePipelines} onChange={(c) => setAutoCreatePipelines(c)}>
                Автосоздавать новые пульповоды
              </Checkbox>
            </div>
          </div>
        ) : null}

        {selectedFile && !report ? (
          <InlineMessage
            status="info"
            type="colorful"
            closable={false}
            text={`Выбран файл: ${selectedFile.file_name} (${(selectedFile.file_size_bytes / 1024).toFixed(1)} КБ). Нажмите «Загрузить в базу» для импорта и пересчёта.`}
          />
        ) : null}

        {report ? renderReportContent(report) : null}
      </div>

      <div className="surface-panel field-stack" style={{ gap: 12 }}>
        <Typography styleType="subtitle-1" weight="bold">
          Журнал загрузок
        </Typography>
        <div className="table-scroll-x">
          <Table<UploadLogSummaryDto>
            cols={logCols}
            data={logs}
            keyName="id"
            hiddenHeader
            hiddenFooter
            size="s"
            width="100%"
          />
        </div>
      </div>

      <Modal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailModal ? `Отчёт загрузки — ${detailModal.file_name}` : 'Отчёт загрузки'}
        width={760}
        footer={
          <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
            <Button htmlType="button" styleType="primary" size="m" onClick={() => setDetailModal(null)}>
              Закрыть
            </Button>
          </div>
        }
      >
        {detailModal ? renderReportContent(detailModal) : null}
      </Modal>
    </div>
  )
}
