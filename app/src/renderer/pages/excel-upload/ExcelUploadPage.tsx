import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Button,
  Checkbox,
  InlineMessage,
  Modal,
  Selector,
  Steps,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'svs-react-ui'
import type { TabItem, TableColProps } from 'svs-react-ui'
import { DeleteIconM, UploadIconM } from 'svs-react-ui/icons'
import {
  TEMPLATE_V2_COLUMN_SPECS,
  TEMPLATE_V2_MARKER,
  TEMPLATE_V2_RULES,
} from '@domain/excelTemplateV2'
import type {
  DeleteUploadPreviewDto,
  ExcelImportMode,
  SkippedRowReportDto,
  UploadLogSummaryDto,
  UploadReportDto,
  UploadSheetReportDto,
} from '@domain/types'
import { slurryClient } from '@/shared/api/slurryClient'
import { formatDateTimeRu } from '@/shared/lib/format'

interface SkippedTableRow extends SkippedRowReportDto {
  rowKey: string
}

interface TemplateColRow {
  col: string
  header: string
  required: string
  format: string
  example: string
}

const SAMPLE_SHEET2_ROWS = [
  {
    key: 'r1',
    line: '1',
    picket: '0 (Стена ПНС)',
    pipe: '1,0,1',
    type: 'Труба',
    group: 'К-1',
    length: '11.20',
    date: '15.10.2027',
    repairs: '10.2020 М; 06.2023 Р',
    points: '9.10 | 9.00 | 8.50 | 6.40 | 6.90 | 7.40 | 8.30 | 8.90',
  },
  {
    key: 'r2',
    line: '1',
    picket: '0 (Стена ПНС)',
    pipe: '1,0,2',
    type: 'Угловая',
    group: 'К-1',
    length: '8.40',
    date: '15.10.2027',
    repairs: '06.2022 М',
    points: '10.80 | 9.50 | 8.10 | Н/Д | 9.60 | 10.10 | 9.90 | 10.40',
  },
  {
    key: 'r3',
    line: '1',
    picket: '0 (Стена ПНС)',
    pipe: 'Бандаж №1',
    type: 'Бандаж',
    group: 'К-1',
    length: '0.17',
    date: '—',
    repairs: '—',
    points: '— (не измеряется)',
  },
]

const PAGE_SIZE = 20

export const ExcelUploadPage: React.FC<{ canEdit: boolean; isDark: boolean }> = ({
  canEdit,
  isDark,
}) => {
  const [selectedFile, setSelectedFile] = useState<{
    file_path: string
    file_name: string
    file_size_bytes: number
  } | null>(null)
  const [importMode, setImportMode] = useState<ExcelImportMode>('strict_v2')
  const [overwriteManual, setOverwriteManual] = useState(true)
  const [autoCreatePipelines, setAutoCreatePipelines] = useState(true)
  const [step, setStep] = useState(0)
  const [importing, setImporting] = useState(false)
  const [report, setReport] = useState<UploadReportDto | null>(null)
  const [logs, setLogs] = useState<UploadLogSummaryDto[]>([])
  const [detailModal, setDetailModal] = useState<UploadReportDto | null>(null)
  const [skippedPage, setSkippedPage] = useState(1)
  const [templateOpen, setTemplateOpen] = useState(false)
  const [templateTab, setTemplateTab] = useState<'sheet1' | 'sheet2'>('sheet1')
  const [deletePreview, setDeletePreview] = useState<DeleteUploadPreviewDto | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const modalSurfaceStyle: React.CSSProperties = {
    background: isDark ? '#161c2c' : '#ffffff',
    color: isDark ? '#e2e8f0' : '#0f172a',
    borderRadius: 10,
    boxShadow: '0 20px 50px rgba(15, 23, 42, 0.32)',
  }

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
    setNotice('')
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
        setSkippedPage(1)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка выбора файла.')
    }
  }

  const handleRunImport = async () => {
    if (!selectedFile) return
    setImporting(true)
    setError('')
    setNotice('')
    try {
      const res = await slurryClient.runExcelImport({
        file_path: selectedFile.file_path,
        overwrite_manual: overwriteManual,
        auto_create_pipelines: autoCreatePipelines,
        import_mode: importMode,
      })
      setReport(res)
      setSkippedPage(1)
      setStep(2)
      await loadLogs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки файла Excel.')
    } finally {
      setImporting(false)
    }
  }

  const handleDownloadTemplate = async () => {
    setError('')
    try {
      const res = await slurryClient.downloadTemplate()
      if (!res.canceled && res.saved_path) {
        setNotice(`Эталонный шаблон Excel v2 сохранён: ${res.saved_path}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить шаблон Excel.')
    }
  }

  const handleExportSkipped = async (uploadLogId: number, format: 'xlsx' | 'csv') => {
    setError('')
    try {
      const res = await slurryClient.exportSkippedRows(uploadLogId, format)
      if (!res.canceled && res.saved_path) {
        setNotice(
          `Выгружено пропущенных строк (${res.rows_exported ?? 0}) в файл: ${res.saved_path}`,
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выгрузить пропущенные строки.')
    }
  }

  const handleOpenDeletePreview = async (uploadLogId: number) => {
    setError('')
    try {
      const prev = await slurryClient.previewDeleteUpload(uploadLogId)
      setDeletePreview(prev)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось подготовить предпросмотр удаления.')
    }
  }

  const handleConfirmDelete = async () => {
    if (!deletePreview) return
    setDeleting(true)
    setError('')
    try {
      const res = await slurryClient.deleteUpload(deletePreview.upload_log_id)
      setNotice(
        `Загрузка «${deletePreview.file_name}» удалена: откачено замеров ${res.deleted_measurements}, удалено автосозданных труб ${res.deleted_pipes}, пересчитано оставшихся труб ${res.recalculated_pipes}.`,
      )
      if (report?.id === deletePreview.upload_log_id) setReport(null)
      if (detailModal?.id === deletePreview.upload_log_id) setDetailModal(null)
      setDeletePreview(null)
      await loadLogs()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка удаления загрузки.')
    } finally {
      setDeleting(false)
    }
  }

  const logCols: TableColProps<UploadLogSummaryDto>[] = [
    { name: 'uploaded_at', title: 'Дата', width: 135, render: (v) => formatDateTimeRu(String(v)) },
    {
      name: 'file_name',
      title: 'Файл Excel',
      width: 220,
      render: (v) => (
        <Typography styleType="body-2" weight="semibold">
          {String(v)}
        </Typography>
      ),
    },
    { name: 'uploaded_by', title: 'Загрузил', width: 145 },
    {
      name: 'sheets_processed',
      title: 'Листы',
      width: 125,
      render: (_, r) => `${r.sheets_processed} загр. / ${r.sheets_skipped} проп.`,
    },
    { name: 'rows_loaded', title: 'Строк', width: 70 },
    { name: 'rows_skipped', title: 'Проп.', width: 65 },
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
      title: 'Действия',
      width: 165,
      render: (_, r) => (
        <div className="toolbar-group" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <Button
            htmlType="button"
            styleType="link"
            size="s"
            onClick={async () => {
              const detail = await slurryClient.getUploadLogDetail(r.id)
              if (detail) {
                setSkippedPage(1)
                setDetailModal(detail)
              }
            }}
          >
            Отчёт
          </Button>
          {canEdit ? (
            <Button
              htmlType="button"
              styleType="link"
              size="s"
              beforeContent={<DeleteIconM />}
              onClick={() => void handleOpenDeletePreview(r.id)}
            >
              Удалить
            </Button>
          ) : null}
        </div>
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

  const skippedCols: TableColProps<SkippedTableRow>[] = [
    { name: 'sheet_name', title: 'Лист', width: 120 },
    { name: 'row_number', title: 'Строка', width: 75 },
    { name: 'reason', title: 'Причина пропуска', width: 250 },
    { name: 'raw_text', title: 'Исходные данные' },
  ]

  const tplSpecCols: TableColProps<TemplateColRow>[] = [
    { name: 'col', title: 'Кол.', width: 62 },
    { name: 'header', title: 'Точный заголовок (стр. 1)', width: 195 },
    { name: 'required', title: 'Обяз.', width: 65 },
    { name: 'format', title: 'Формат / валидация', width: 250 },
    { name: 'example', title: 'Пример значения' },
  ]

  const sampleCols: TableColProps<(typeof SAMPLE_SHEET2_ROWS)[number]>[] = [
    { name: 'line', title: 'Линия', width: 65 },
    { name: 'picket', title: 'Пикет', width: 125 },
    { name: 'pipe', title: 'Труба', width: 95 },
    { name: 'type', title: 'Тип объекта', width: 105 },
    { name: 'group', title: 'Группа', width: 65 },
    { name: 'length', title: 'Длина, м', width: 75 },
    { name: 'date', title: 'Дата замера', width: 100 },
    { name: 'repairs', title: 'История (М / Р)', width: 150 },
    { name: 'points', title: 'Т. 1 ... Т. 8', width: 260 },
  ]

  const renderReportContent = (rep: UploadReportDto) => {
    const totalSkipped = rep.skipped_rows.length
    const totalPages = Math.max(1, Math.ceil(totalSkipped / PAGE_SIZE))
    const safePage = Math.min(skippedPage, totalPages)
    const startIdx = (safePage - 1) * PAGE_SIZE
    const pagedSkipped: SkippedTableRow[] = rep.skipped_rows
      .slice(startIdx, startIdx + PAGE_SIZE)
      .map((sr, i) => ({ ...sr, rowKey: `${sr.sheet_name}:${sr.row_number}:${startIdx + i}` }))

    return (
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

        {totalSkipped > 0 ? (
          <div className="field-stack" style={{ gap: 8 }}>
            <div className="toolbar-row">
              <Typography styleType="subtitle-2" weight="bold">
                Пропущенные строки: показаны {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, totalSkipped)} из{' '}
                {totalSkipped}
              </Typography>
              <div className="toolbar-group" style={{ gap: 6 }}>
                <Button
                  htmlType="button"
                  styleType="secondary"
                  size="s"
                  disabled={safePage <= 1}
                  onClick={() => setSkippedPage((p) => Math.max(1, p - 1))}
                >
                  ← Назад
                </Button>
                <Typography styleType="caption-1">
                  Стр. {safePage} / {totalPages}
                </Typography>
                <Button
                  htmlType="button"
                  styleType="secondary"
                  size="s"
                  disabled={safePage >= totalPages}
                  onClick={() => setSkippedPage((p) => Math.min(totalPages, p + 1))}
                >
                  Вперёд →
                </Button>
                <Button
                  htmlType="button"
                  styleType="primary"
                  size="s"
                  onClick={() => void handleExportSkipped(rep.id, 'xlsx')}
                >
                  Выгрузить все ({totalSkipped}) в Excel
                </Button>
                <Button
                  htmlType="button"
                  styleType="secondary"
                  size="s"
                  onClick={() => void handleExportSkipped(rep.id, 'csv')}
                >
                  CSV
                </Button>
              </div>
            </div>
            <div className="table-scroll-x">
              <Table<SkippedTableRow>
                cols={skippedCols}
                data={pagedSkipped}
                keyName="rowKey"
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
  }

  const templateColsData = useMemo<TemplateColRow[]>(
    () => TEMPLATE_V2_COLUMN_SPECS.map((c) => ({ ...c })),
    [],
  )

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      {!canEdit ? (
        <InlineMessage
          status="warning"
          type="colorful"
          closable={false}
          text="Режим «Просмотр»: загрузка и удаление файлов Excel отключены. Доступен просмотр журнала и скачивание шаблона."
        />
      ) : null}

      {error ? <InlineMessage status="error" type="colorful" closable={false} text={error} /> : null}
      {notice ? <InlineMessage status="success" type="colorful" closable={false} text={notice} /> : null}

      <div className="surface-panel field-stack" style={{ gap: 16 }}>
        <div className="toolbar-row">
          <div className="field-stack" style={{ gap: 2 }}>
            <Typography styleType="title-3" weight="bold">
              Импорт замеров из Excel
            </Typography>
            <Typography styleType="caption-1">
              Строгий детерминированный шаблон v2 (Лист 1 «Инструкция», Лист 2+ данные) + режим совместимости для архивов 2022–2026
            </Typography>
          </div>
          <div className="toolbar-group" style={{ gap: 8 }}>
            <Button
              htmlType="button"
              styleType="secondary"
              size="m"
              onClick={() => {
                setTemplateTab('sheet1')
                setTemplateOpen(true)
              }}
            >
              Структура шаблона (Лист 1 / Лист 2)
            </Button>
            <Button
              htmlType="button"
              styleType="secondary"
              size="m"
              beforeContent={<UploadIconM />}
              onClick={() => void handleDownloadTemplate()}
            >
              Скачать шаблон Excel (v2)
            </Button>
          </div>
        </div>

        <Steps itemsCount={3} currentItem={step + 1} onStepClick={() => undefined} />

        {canEdit ? (
          <div className="field-stack" style={{ gap: 10 }}>
            <div className="toolbar-row">
              <div className="toolbar-group">
                <Selector
                  size="m"
                  width={430}
                  value={importMode}
                  items={[
                    { label: 'Строгий шаблон v2 (2027+, рекомендуется)', value: 'strict_v2' },
                    { label: 'Архивный цеховой формат (2022–2026)', value: 'legacy_compat' },
                  ]}
                  onChange={(v) => setImportMode(String(v) as ExcelImportMode)}
                />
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
            text={`Выбран файл: ${selectedFile.file_name} (${(selectedFile.file_size_bytes / 1024).toFixed(1)} КБ). Режим разбора: ${importMode === 'strict_v2' ? 'Строгий шаблон v2' : 'Архивный цеховой формат'}.`}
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

      {/* Report Detail Modal */}
      <Modal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailModal ? `Отчёт загрузки — ${detailModal.file_name}` : 'Отчёт загрузки'}
        width={820}
        style={modalSurfaceStyle}
        wrapperStyle={{ background: 'rgba(15, 23, 42, 0.52)' }}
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

      {/* Strict Excel Template v2 Structure Modal */}
      <Modal
        open={templateOpen}
        onClose={() => setTemplateOpen(false)}
        title="Структура строгого шаблона Excel v2 (Шаблон_замеров_пульповодов_v2.xlsx)"
        width={920}
        style={modalSurfaceStyle}
        wrapperStyle={{ background: 'rgba(15, 23, 42, 0.52)' }}
        footer={
          <div className="toolbar-row" style={{ width: '100%' }}>
            <Typography
              styleType="caption-1"
              style={{ color: isDark ? '#cbd5e1' : '#475569' }}
            >
              Маркер версии: <b>{TEMPLATE_V2_MARKER}</b> · Лист 1 «Инструкция» пропускается парсером автоматически
            </Typography>
            <div className="toolbar-group">
              <Button htmlType="button" styleType="secondary" size="m" onClick={() => setTemplateOpen(false)}>
                Закрыть
              </Button>
              <Button
                htmlType="button"
                styleType="primary"
                size="m"
                beforeContent={<UploadIconM />}
                onClick={async () => {
                  setTemplateOpen(false)
                  await handleDownloadTemplate()
                }}
              >
                Скачать шаблон .xlsx
              </Button>
            </div>
          </div>
        }
      >
        <div className="field-stack" style={{ gap: 12 }}>
          <Tabs
            activeKey={templateTab}
            onChange={(k) => setTemplateTab(String(k) as 'sheet1' | 'sheet2')}
            size="s"
            items={
              [
                { key: 'sheet1', label: 'Лист 1: «Инструкция» (обязательно первый)' },
                { key: 'sheet2', label: 'Лист 2+: «ПВ 1» (пример листа данных)' },
              ] satisfies TabItem[]
            }
          />

          {templateTab === 'sheet1' ? (
            <div className="field-stack" style={{ gap: 10 }}>
              <div
                className="tpl-sheet-box field-stack"
                style={{
                  gap: 6,
                  background: isDark ? '#1e273a' : undefined,
                  borderColor: isDark ? '#334155' : undefined,
                  color: isDark ? '#e2e8f0' : undefined,
                }}
              >
                <Typography
                  styleType="subtitle-2"
                  weight="bold"
                  style={{ color: isDark ? '#f1f5f9' : undefined }}
                >
                  6 обязательных правил заполнения для подрядчиков (размещены на Листе 1)
                </Typography>
                {TEMPLATE_V2_RULES.map((rule, i) => (
                  <Typography
                    key={i}
                    styleType="caption-1"
                    style={{ color: isDark ? '#cbd5e1' : '#334155' }}
                  >
                    {i + 1}. {rule}
                  </Typography>
                ))}
              </div>
              <div className="table-scroll-x">
                <Table<TemplateColRow>
                  cols={tplSpecCols}
                  data={templateColsData}
                  keyName="col"
                  hiddenHeader
                  hiddenFooter
                  size="s"
                  width="100%"
                />
              </div>
            </div>
          ) : (
            <div className="field-stack" style={{ gap: 10 }}>
              <InlineMessage
                status="info"
                type="colorful"
                closable={false}
                text="Начиная с Листа 2: каждый лист соответствует одному пульповоду (имя вкладки = имя ПВ). В колонках D и E настроены выпадающие списки Excel, объединение ячеек в строках данных запрещено."
              />
              <div className="table-scroll-x">
                <Table<(typeof SAMPLE_SHEET2_ROWS)[number]>
                  cols={sampleCols}
                  data={SAMPLE_SHEET2_ROWS}
                  keyName="key"
                  hiddenHeader
                  hiddenFooter
                  size="s"
                  width="100%"
                />
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Delete Upload Confirmation Preview Modal */}
      <Modal
        open={Boolean(deletePreview)}
        onClose={() => setDeletePreview(null)}
        title={`Удалить загрузку «${deletePreview?.file_name ?? ''}»?`}
        width={560}
        style={modalSurfaceStyle}
        wrapperStyle={{ background: 'rgba(15, 23, 42, 0.52)' }}
        footer={
          <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
            <Button
              htmlType="button"
              styleType="secondary"
              size="m"
              onClick={() => setDeletePreview(null)}
            >
              Отмена
            </Button>
            <Button
              htmlType="button"
              styleType="primary"
              size="m"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
            >
              {deleting ? 'Откат...' : 'Удалить файл и откатить данные'}
            </Button>
          </div>
        }
      >
        {deletePreview ? (
          <div className="field-stack" style={{ gap: 12 }}>
            <InlineMessage
              status="warning"
              type="colorful"
              closable={false}
              text={`Будет удалено замеров: ${deletePreview.measurements_to_delete}, автосозданных труб без других замеров: ${deletePreview.pipes_to_delete}, оставшихся труб к пересчёту: ${deletePreview.pipes_to_recalculate}.`}
            />
            {deletePreview.manual_edits_affected > 0 ? (
              <InlineMessage
                status="error"
                type="colorful"
                closable={false}
                text={`Внимание: в замерах этого файла присутствуют ручные правки (${deletePreview.manual_edits_affected} шт.; трубы: ${deletePreview.sample_manual_pipes.join(', ')}) — они также будут удалены!`}
              />
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
