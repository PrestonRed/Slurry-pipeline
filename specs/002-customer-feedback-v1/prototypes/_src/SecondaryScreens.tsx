import React, { useMemo, useState } from 'react'
import {
  Button,
  Checkbox,
  InlineMessage,
  Input,
  InputNumber,
  Modal,
  Selector,
  Steps,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'svs-react-ui'
import type { TabItem, TableColProps } from 'svs-react-ui'
import { CheckIconM, DeleteIconM, PlusIconM, UploadIconM } from 'svs-react-ui/icons'
import { DiffBox, DiffPill } from './DiffBadge'
import {
  INITIAL_PIPELINE_RATES,
  INITIAL_SECTORS,
  INITIAL_UPLOAD_LOGS,
  MOCK_SKIPPED_ROWS,
  TEMPLATE_V2_COLUMNS,
  TEMPLATE_V2_RULES,
  TEMPLATE_V2_SAMPLE_ROWS,
  type MockPipe,
  type PipelineWearRate,
  type SectorItem,
  type SkippedRowMock,
  type TemplateColumnSpec,
  type TemplateSampleRow,
  type ThresholdGroup,
  type UploadLogMock,
} from './mockData'

/* =========================================================
   1. EXCEL UPLOAD SCREEN (п. 5a, 5b, 5d + Звонок шаблон)
   ========================================================= */
export const ExcelUploadView: React.FC<{ showDiff: boolean; isDark: boolean }> = ({
  showDiff,
  isDark,
}) => {
  const [logs, setLogs] = useState<UploadLogMock[]>(INITIAL_UPLOAD_LOGS)
  const [page, setPage] = useState(1)
  const pageSize = 10
  const [deleteTarget, setDeleteTarget] = useState<UploadLogMock | null>(null)
  const [templateOpen, setTemplateOpen] = useState(false)
  const [templateTab, setTemplateTab] = useState<'sheet1' | 'sheet2'>('sheet1')
  const [importMode, setImportMode] = useState<'strict_v2' | 'legacy_compat'>('strict_v2')
  const [toast, setToast] = useState('')

  const tplCols: TableColProps<TemplateColumnSpec>[] = [
    { name: 'col', title: 'Кол.', width: 56, render: (v) => <b>{String(v)}</b> },
    { name: 'header', title: 'Точный заголовок (стр. 1)', width: 195 },
    { name: 'required', title: 'Обяз.', width: 65 },
    { name: 'format', title: 'Формат / валидация', width: 185 },
    { name: 'example', title: 'Пример значения' },
  ]

  const sampleCols: TableColProps<TemplateSampleRow>[] = [
    { name: 'line', title: 'A: Линия', width: 72 },
    { name: 'picket', title: 'B: Пикет', width: 115 },
    { name: 'pipe', title: 'C: Труба', width: 92 },
    { name: 'obj_type', title: 'D: Тип объекта', width: 105 },
    { name: 'group', title: 'E: Группа', width: 74 },
    { name: 'length_m', title: 'F: Длина, м', width: 82 },
    { name: 'date', title: 'G: Дата замера', width: 105 },
    { name: 'history', title: 'J: История замен и разв.', width: 155 },
    { name: 't1', title: 'L: Т. 1', width: 64 },
    { name: 't2', title: 'M: Т. 2', width: 64 },
    { name: 't3', title: 'N: Т. 3', width: 64 },
    { name: 't4', title: 'O: Т. 4', width: 64 },
  ]

  const totalSkipped = MOCK_SKIPPED_ROWS.length
  const totalPages = Math.ceil(totalSkipped / pageSize)
  const pagedSkipped = MOCK_SKIPPED_ROWS.slice((page - 1) * pageSize, page * pageSize)
  const rangeStart = (page - 1) * pageSize + 1
  const rangeEnd = Math.min(page * pageSize, totalSkipped)

  const skippedCols: TableColProps<SkippedRowMock>[] = [
    { name: 'sheet_name', title: 'Лист', width: 85 },
    { name: 'row_number', title: 'Строка', width: 75 },
    { name: 'reason', title: 'Причина пропуска', width: 250 },
    { name: 'raw_text', title: 'Исходные данные' },
  ]

  const logCols: TableColProps<UploadLogMock>[] = [
    { name: 'uploaded_at', title: 'Дата', width: 130 },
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
    { name: 'uploaded_by', title: 'Загрузил', width: 170 },
    { name: 'rows_loaded', title: 'Загружено', width: 88 },
    { name: 'rows_skipped', title: 'Пропущено', width: 92 },
    {
      name: 'status',
      title: 'Статус',
      width: 105,
      render: (v) => (
        <Tag.StatusTag status={v === 'success' ? 'success' : 'warning'} variant="outline" size="s" closable={false}>
          {v === 'success' ? 'Успешно' : 'Частично'}
        </Tag.StatusTag>
      ),
    },
    {
      name: 'id',
      title: 'Удаление',
      width: 115,
      render: (_, r) => (
        <Button
          htmlType="button"
          styleType="link"
          size="s"
          beforeContent={<DeleteIconM />}
          onClick={() => setDeleteTarget(r)}
        >
          Удалить
        </Button>
      ),
    },
  ]

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      {toast ? <InlineMessage status="success" type="colorful" closable={false} text={toast} /> : null}

      <div className="surface-panel field-stack" style={{ gap: 14 }}>
        <div className="toolbar-row">
          <div className="field-stack" style={{ gap: 2 }}>
            <Typography styleType="title-3" weight="bold">
              Импорт замеров из Excel
            </Typography>
            <Typography styleType="caption-1">
              Исправлен разбор «Пульповод 1.xlsx»: необъединённые даты блока, бандажи №1/№2, колонки ремонтов 22г./23г.
            </Typography>
          </div>
          <DiffBox
            show={showDiff}
            kind="added"
            badgeLabel="Строгий шаблон v2 (Лист 1 Инструкция)"
            refCode="Звонок + п. 5b"
            was="Единого строгого формата не было; разбор строился на хрупких эвристиках."
            now="Строгий шаблон v2: Лист 1 — «Инструкция» с правилами, со 2-го листа — данные (A..K + Т.1..Т.N, без merge-ячеек). Можно посмотреть и скачать."
          >
            <div className="toolbar-group" style={{ gap: 8, padding: 4 }}>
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
                styleType="primary"
                size="m"
                beforeContent={<UploadIconM />}
                onClick={() =>
                  setToast('Скачан эталонный «Шаблон_замеров_пульповодов_v2.xlsx» (Лист 1: «Инструкция», Лист 2: «ПВ 1» с выпадающими списками).')
                }
              >
                Скачать шаблон Excel (v2)
              </Button>
            </div>
          </DiffBox>
        </div>

        <Steps itemsCount={3} currentItem={3} onStepClick={() => undefined} />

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
              onChange={(v) => setImportMode(String(v) as 'strict_v2' | 'legacy_compat')}
            />
            <Button
              htmlType="button"
              styleType="primary"
              size="m"
              beforeContent={<UploadIconM />}
              onClick={() =>
                setToast(
                  importMode === 'strict_v2'
                    ? 'Строгий импорт v2: Лист 1 «Инструкция» пропущен штатно, Лист 2 «ПВ 1» загружен детерминированно (0 ошибок).'
                    : 'Архивный импорт: 1105 валидных строк загружено, 154 бандажа пронумерованы (Бандаж №1, №2…).',
                )
              }
            >
              Выбрать и загрузить .xlsx
            </Button>
            <Checkbox checked onChange={() => undefined}>
              Перезаписывать ручные правки на ту же дату
            </Checkbox>
          </div>
          <DiffPill
            show={showDiff}
            kind="changed"
            label="2 режима импорта"
            refCode="п. 5b"
            was="Один эвристический парсер (887 пропусков на «Пульповод 1.xlsx»)."
            now="Строгий детерминированный режим v2 по умолчанию + режим совместимости для архивов 2022–2026."
          />
        </div>

        <InlineMessage
          status="warning"
          type="colorful"
          closable={false}
          text="Последний импорт «Пульповод 1.xlsx»: листов обработано 1 (пропущено 0), строк загружено 1105 (пропущено 45; бандажи 154 шт. пронумерованы и скрыты в Матрице)."
        />

        <DiffBox
          show={showDiff}
          kind="changed"
          badgeLabel="Все пропуски + экспорт"
          refCode="п. 5a"
          was="Таблица жёстко обрезалась до 20 строк без пояснения и без выгрузки."
          now="Постраничный просмотр всех пропущенных строк с диапазоном и выгрузка полного списка в .xlsx/.csv."
        >
          <div className="field-stack" style={{ gap: 10, padding: 6 }}>
            <div className="toolbar-row">
              <Typography styleType="subtitle-2" weight="bold">
                Пропущенные строки: показаны {rangeStart}–{rangeEnd} из {totalSkipped}
              </Typography>
              <div className="toolbar-group" style={{ gap: 8 }}>
                <Button
                  htmlType="button"
                  styleType="secondary"
                  size="s"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  ← Назад
                </Button>
                <Typography styleType="caption-1">
                  Стр. {page} / {totalPages}
                </Typography>
                <Button
                  htmlType="button"
                  styleType="secondary"
                  size="s"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Вперёд →
                </Button>
                <Button
                  htmlType="button"
                  styleType="primary"
                  size="s"
                  onClick={() =>
                    setToast(`Выгружен полный список пропущенных строк (${totalSkipped} записей) в файл «Пульповод 1_пропуски.xlsx».`)
                  }
                >
                  Выгрузить все ({totalSkipped}) в Excel
                </Button>
              </div>
            </div>
            <div className="table-scroll-x">
              <Table<SkippedRowMock>
                cols={skippedCols}
                data={pagedSkipped}
                keyName="key"
                hiddenHeader
                hiddenFooter
                size="s"
                width="100%"
              />
            </div>
          </div>
        </DiffBox>
      </div>

      <DiffBox
        show={showDiff}
        kind="added"
        badgeLabel="Удаление загруженного файла"
        refCode="п. 5d"
        was="Журнал загрузок позволял только открыть отчёт."
        now="Добавлено удаление файла вместе с загруженными замерами и автосозданными трубами с окном предпросмотра."
      >
        <div className="surface-panel field-stack" style={{ gap: 10 }}>
          <Typography styleType="subtitle-1" weight="bold">
            Журнал загрузок
          </Typography>
          <div className="table-scroll-x">
            <Table<UploadLogMock>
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
      </DiffBox>

      <Modal
        open={templateOpen}
        onClose={() => setTemplateOpen(false)}
        title="Структура строгого шаблона Excel v2 (Шаблон_замеров_пульповодов_v2.xlsx)"
        width={920}
        style={{
          background: isDark ? '#161c2c' : '#ffffff',
          color: isDark ? '#e2e8f0' : '#0f172a',
          borderRadius: 10,
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.32)',
        }}
        wrapperStyle={{ background: 'rgba(15, 23, 42, 0.52)' }}
        footer={
          <div className="toolbar-row" style={{ width: '100%' }}>
            <Typography
              styleType="caption-1"
              style={{ color: isDark ? '#cbd5e1' : '#475569' }}
            >
              Маркер версии: <b>TEMPLATE_VERSION=2.0</b> · Лист 1 «Инструкция» пропускается парсером автоматически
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
                onClick={() => {
                  setTemplateOpen(false)
                  setToast('Скачан эталонный «Шаблон_замеров_пульповодов_v2.xlsx» (Лист 1: «Инструкция», Лист 2: «ПВ 1»).')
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
                <Table<TemplateColumnSpec>
                  cols={tplCols}
                  data={TEMPLATE_V2_COLUMNS}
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
                text="Начиная с Листа 2: каждый лист соответствует одному пульповоду (имя вкладки = имя ПВ). В колонках D и E настроены выпадающие списки Excel, объединение ячеек запрещено."
              />
              <div className="table-scroll-x">
                <Table<TemplateSampleRow>
                  cols={sampleCols}
                  data={TEMPLATE_V2_SAMPLE_ROWS}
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

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Удалить загрузку «${deleteTarget?.file_name ?? ''}»?`}
        width={540}
        style={{
          background: isDark ? '#161c2c' : '#ffffff',
          color: isDark ? '#e2e8f0' : '#0f172a',
          borderRadius: 10,
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.32)',
        }}
        wrapperStyle={{ background: 'rgba(15, 23, 42, 0.52)' }}
        footer={
          <div className="toolbar-group" style={{ justifyContent: 'flex-end', width: '100%' }}>
            <Button htmlType="button" styleType="secondary" size="m" onClick={() => setDeleteTarget(null)}>
              Отмена
            </Button>
            <Button
              htmlType="button"
              styleType="primary"
              size="m"
              onClick={() => {
                if (!deleteTarget) return
                setLogs((prev) => prev.filter((l) => l.id !== deleteTarget.id))
                setToast(
                  `Загрузка «${deleteTarget.file_name}» удалена: откачено ${deleteTarget.measurements_count} замеров и ${deleteTarget.created_pipes_count} автосозданных труб; матрица пересчитана.`,
                )
                setDeleteTarget(null)
              }}
            >
              Удалить файл и данные
            </Button>
          </div>
        }
      >
        {deleteTarget ? (
          <div className="field-stack" style={{ gap: 12 }}>
            <InlineMessage
              status="warning"
              type="colorful"
              closable={false}
              text={`Будет удалено замеров: ${deleteTarget.measurements_count}, автосозданных труб без других замеров: ${deleteTarget.created_pipes_count}. Оставшиеся трубы будут пересчитаны автоматически.`}
            />
            {deleteTarget.manual_edits_affected > 0 ? (
              <InlineMessage
                status="error"
                type="colorful"
                closable={false}
                text={`Внимание: в замерах этого файла присутствуют ручные правки (${deleteTarget.manual_edits_affected} шт.: трубы 1,0,1; 1,0,2) — они также будут удалены!`}
              />
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

/* =========================================================
   2. THRESHOLDS SCREEN (п. 1a Аварийная толщина + п. 1c N)
   ========================================================= */
export const ThresholdsView: React.FC<{
  thresholds: ThresholdGroup[]
  onChange: (next: ThresholdGroup[]) => void
  showDiff: boolean
}> = ({ thresholds, onChange, showDiff }) => {
  const [saved, setSaved] = useState('')

  const invalid = thresholds.filter(
    (g) => g.emergency_thickness_mm > g.replace_thickness_mm || g.turn_thickness_mm < g.replace_thickness_mm,
  )

  const patch = (code: ThresholdGroup['code'], p: Partial<ThresholdGroup>) => {
    setSaved('')
    onChange(thresholds.map((g) => (g.code === code ? { ...g, ...p } : g)))
  }

  const cols: TableColProps<ThresholdGroup>[] = [
    {
      name: 'code',
      title: 'Группа',
      width: 72,
      render: (v) => (
        <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
          {String(v)}
        </Tag.StatusTag>
      ),
    },
    { name: 'description', title: 'Применение по Регламенту', width: 310 },
    {
      name: 'emergency_thickness_mm',
      title: showDiff ? '★ Аварийная, мм (NEW)' : 'Аварийная, мм',
      width: 155,
      render: (_, r) => (
        <div
          style={
            showDiff
              ? { outline: '2px dashed #10b981', outlineOffset: 2, borderRadius: 6, padding: 2 }
              : undefined
          }
        >
          <InputNumber
            size="m"
            wrapperStyle={{ width: '100%' }}
            value={r.emergency_thickness_mm}
            min={0}
            max={25}
            step={0.5}
            precision={1}
            onChange={(v) =>
              patch(r.code, { emergency_thickness_mm: typeof v === 'number' ? v : r.emergency_thickness_mm })
            }
          />
        </div>
      ),
    },
    {
      name: 'replace_thickness_mm',
      title: 'Замена, мм',
      width: 120,
      render: (_, r) => (
        <InputNumber
          size="m"
          wrapperStyle={{ width: '100%' }}
          value={r.replace_thickness_mm}
          min={1}
          max={25}
          step={0.5}
          precision={1}
          onChange={(v) =>
            patch(r.code, { replace_thickness_mm: typeof v === 'number' ? v : r.replace_thickness_mm })
          }
        />
      ),
    },
    {
      name: 'turn_thickness_mm',
      title: 'Разворот, мм',
      width: 125,
      render: (_, r) => (
        <InputNumber
          size="m"
          wrapperStyle={{ width: '100%' }}
          value={r.turn_thickness_mm}
          min={1}
          max={25}
          step={0.5}
          precision={1}
          onChange={(v) =>
            patch(r.code, { turn_thickness_mm: typeof v === 'number' ? v : r.turn_thickness_mm })
          }
        />
      ),
    },
    {
      name: 'alert_horizon_months',
      title: 'Горизонт N (X мес.)',
      width: 140,
      render: (_, r) => (
        <InputNumber
          size="m"
          wrapperStyle={{ width: '100%' }}
          value={r.alert_horizon_months}
          min={1}
          max={36}
          step={1}
          onChange={(v) =>
            patch(r.code, { alert_horizon_months: typeof v === 'number' ? v : r.alert_horizon_months })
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
          onChange={(v) =>
            patch(r.code, {
              non_measurable_period_months:
                typeof v === 'number' ? v : r.non_measurable_period_months,
            })
          }
        />
      ),
    },
  ]

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      <DiffBox
        show={showDiff}
        kind="added"
        badgeLabel="Новый столбец «Аварийная, мм»"
        refCode="п. 1a, 1c"
        was="В таблице были только «Замена, мм» и «Разворот, мм»."
        now="Добавлен порог «Аварийная, мм» (К-1: 4,0; К-2: 3,0; К-3: 3,0) с проверкой Аварийная ≤ Замена ≤ Разворот. Попробуйте ввести значение > Замены!"
      >
        <div className="surface-panel field-stack" style={{ gap: 12 }}>
          <div className="toolbar-row">
            <div className="field-stack" style={{ gap: 2 }}>
              <Typography styleType="title-3" weight="bold">
                Критические толщины замены, аварийности и разворота
              </Typography>
              <Typography styleType="caption-1">
                Правило валидации: 0 ≤ Аварийная ≤ Замена ≤ Разворот · Столбец «Горизонт N» задаёт X мес. для плашки «Эксплуатация»
              </Typography>
            </div>
            <Button
              htmlType="button"
              styleType="primary"
              size="m"
              disabled={invalid.length > 0}
              beforeContent={<CheckIconM />}
              onClick={() => setSaved('Пороги сохранены. Аварийные трубы и плашка «Эксплуатация» на Матрице обновлены.')}
            >
              Сохранить пороги
            </Button>
          </div>

          {invalid.length > 0 ? (
            <InlineMessage
              status="error"
              type="colorful"
              closable={false}
              text={`Ошибка проверки (${invalid.map((g) => g.code).join(', ')}): должно выполняться правило «Аварийная ≤ Замена ≤ Разворот».`}
            />
          ) : null}
          {saved ? <InlineMessage status="success" type="colorful" closable={false} text={saved} /> : null}

          <div className="table-scroll-x">
            <Table<ThresholdGroup>
              cols={cols}
              data={thresholds}
              keyName="code"
              hiddenHeader
              hiddenFooter
              size="s"
              width="100%"
            />
          </div>
        </div>
      </DiffBox>
    </div>
  )
}

/* =========================================================
   3. WEAR & PROFILES SCREEN (п. 7a ставки по ПВ + п. 7b секторы и выбор точек)
   ========================================================= */
export const WearProfilesView: React.FC<{ showDiff: boolean }> = ({ showDiff }) => {
  const [globalRate, setGlobalRate] = useState(4.5)
  const [pvRates, setPvRates] = useState<PipelineWearRate[]>(INITIAL_PIPELINE_RATES)
  const [sectors, setSectors] = useState<SectorItem[]>(INITIAL_SECTORS)
  const [previewN, setPreviewN] = useState<number>(12)
  const [halfStep, setHalfStep] = useState(true)
  const [pointOverrides, setPointOverrides] = useState<Record<string, number>>({
    '12:4': 1.8,
    '12:9': 1.8,
  })
  const [selectedPt, setSelectedPt] = useState<number | null>(4)
  const [savedMsg, setSavedMsg] = useState('')

  const getSectorForAngle = (angle: number): SectorItem | undefined => {
    const norm = ((angle % 360) + 360) % 360
    return sectors.find((s) =>
      s.start_deg < s.end_deg
        ? norm >= s.start_deg && norm < s.end_deg
        : norm >= s.start_deg || norm < s.end_deg,
    )
  }

  const coverageSum = useMemo(() => {
    return sectors.reduce((acc, s) => {
      const span = s.start_deg < s.end_deg ? s.end_deg - s.start_deg : 360 - s.start_deg + s.end_deg
      return acc + span
    }, 0)
  }, [sectors])

  const coverageValid = Math.abs(coverageSum - 360) < 0.1

  const pvCols: TableColProps<PipelineWearRate>[] = [
    {
      name: 'name',
      title: 'Пульповод',
      width: 220,
      render: (v, r) => (
        <span>
          <b>{String(v)}</b> <span style={{ opacity: 0.65 }}>(Ду {r.diameter_mm})</span>
        </span>
      ),
    },
    {
      name: 'custom_rate',
      title: 'Базовая скорость, мм/год',
      width: 170,
      render: (_, r) => (
        <InputNumber
          size="s"
          wrapperStyle={{ width: '100%' }}
          value={r.custom_rate ?? globalRate}
          min={0.1}
          max={30}
          step={0.1}
          precision={2}
          onChange={(v) => {
            if (typeof v !== 'number') return
            setPvRates((prev) => prev.map((p) => (p.id === r.id ? { ...p, custom_rate: v } : p)))
          }}
        />
      ),
    },
    {
      name: 'diameter_mm',
      title: 'В месяц',
      width: 115,
      render: (_, r) => `${((r.custom_rate ?? globalRate) / 12).toFixed(3)} мм/мес`,
    },
    {
      name: 'id',
      title: 'Источник',
      width: 220,
      render: (_, r) =>
        r.custom_rate !== null ? (
          <div className="toolbar-group" style={{ gap: 6 }}>
            <Tag.StatusTag status="edited" variant="outline" size="s" closable={false}>
              Собственное
            </Tag.StatusTag>
            <Button
              htmlType="button"
              styleType="link"
              size="xs"
              onClick={() =>
                setPvRates((prev) => prev.map((p) => (p.id === r.id ? { ...p, custom_rate: null } : p)))
              }
            >
              Сбросить к {globalRate.toFixed(1)}
            </Button>
          </div>
        ) : (
          <Tag.StatusTag status="neutral" variant="outline" size="s" closable={false}>
            Унаследовано ({globalRate.toFixed(2)})
          </Tag.StatusTag>
        ),
    },
  ]

  const sectorCols: TableColProps<SectorItem>[] = [
    {
      name: 'name',
      title: 'Сектор',
      width: 185,
      render: (_, r) => (
        <Input
          size="s"
          wrapperStyle={{ width: '100%' }}
          value={r.name}
          onChange={(e) =>
            setSectors((prev) => prev.map((s) => (s.id === r.id ? { ...s, name: e.target.value } : s)))
          }
        />
      ),
    },
    {
      name: 'start_deg',
      title: 'От °',
      width: 82,
      render: (_, r) => (
        <InputNumber
          size="s"
          wrapperStyle={{ width: '100%' }}
          value={r.start_deg}
          min={0}
          max={359}
          step={15}
          onChange={(v) =>
            typeof v === 'number' &&
            setSectors((prev) => prev.map((s) => (s.id === r.id ? { ...s, start_deg: v } : s)))
          }
        />
      ),
    },
    {
      name: 'end_deg',
      title: 'До °',
      width: 82,
      render: (_, r) => (
        <InputNumber
          size="s"
          wrapperStyle={{ width: '100%' }}
          value={r.end_deg}
          min={1}
          max={360}
          step={15}
          onChange={(v) =>
            typeof v === 'number' &&
            setSectors((prev) => prev.map((s) => (s.id === r.id ? { ...s, end_deg: v } : s)))
          }
        />
      ),
    },
    {
      name: 'factor',
      title: 'Коэф. k',
      width: 86,
      render: (_, r) => (
        <InputNumber
          size="s"
          wrapperStyle={{ width: '100%' }}
          value={r.factor}
          min={0}
          max={5}
          step={0.1}
          precision={1}
          onChange={(v) =>
            typeof v === 'number' &&
            setSectors((prev) => prev.map((s) => (s.id === r.id ? { ...s, factor: v } : s)))
          }
        />
      ),
    },
    {
      name: 'id',
      title: '',
      width: 48,
      render: (_, r) => (
        <Button
          htmlType="button"
          styleType="link"
          size="xs"
          disabled={sectors.length <= 1}
          beforeContent={<DeleteIconM />}
          onClick={() => setSectors((prev) => prev.filter((s) => s.id !== r.id))}
        />
      ),
    },
  ]

  const step = 360 / previewN
  const pts = Array.from({ length: previewN }, (_, idx) => {
    const ptIndex = idx + 1
    const angle = Number(((idx * step + (halfStep ? step * 0.5 : 0)) % 360).toFixed(1))
    const key = `${previewN}:${ptIndex}`
    const override = pointOverrides[key]
    const sec = getSectorForAngle(angle)
    const factor = override !== undefined ? override : sec?.factor ?? 1
    return { ptIndex, angle, factor, isOverride: override !== undefined, sectorName: sec?.name ?? '—' }
  })

  const selPtObj = pts.find((p) => p.ptIndex === selectedPt) ?? pts[0]

  return (
    <div className="field-stack" style={{ gap: 16 }}>
      {savedMsg ? <InlineMessage status="success" type="colorful" closable={false} text={savedMsg} /> : null}

      <DiffBox
        show={showDiff}
        kind="added"
        badgeLabel="Скорость износа по каждому ПВ"
        refCode="п. 7a"
        was="Редактировалась только единая глобальная скорость (4,5 мм/год); таблица была только для чтения."
        now="Можно задать собственную скорость износа для каждого пульповода отдельно (или сбросить к глобальной)."
      >
        <div className="surface-panel field-stack" style={{ gap: 12 }}>
          <div className="toolbar-row">
            <div className="field-stack" style={{ gap: 2 }}>
              <Typography styleType="title-3" weight="bold">
                Базовая скорость износа по пульповодам (каскад)
              </Typography>
              <Typography styleType="caption-1">
                Глобальное значение используется по умолчанию; для каждого пульповода можно задать собственную ставку
              </Typography>
            </div>
            <div style={{ width: 195 }}>
              <Typography styleType="caption-2">Глобально по умолчанию (мм/год)</Typography>
              <InputNumber
                size="m"
                wrapperStyle={{ width: '100%' }}
                value={globalRate}
                min={0.1}
                max={30}
                step={0.1}
                precision={2}
                onChange={(v) => typeof v === 'number' && setGlobalRate(v)}
              />
            </div>
          </div>

          <div className="table-scroll-x">
            <Table<PipelineWearRate>
              cols={pvCols}
              data={pvRates}
              keyName="id"
              hiddenHeader
              hiddenFooter
              size="s"
              width="100%"
            />
          </div>
        </div>
      </DiffBox>

      <DiffBox
        show={showDiff}
        kind="changed"
        badgeLabel="Секторы в градусах + выбор точек для любого N"
        refCode="п. 7b + Звонок"
        was="Только 2 грубых поля («Верх/Низ» и «Боковые») и фиксированная схема N = 8."
        now="Редактор произвольного числа секторов (От ° — До °, коэф. k), переключатель N (8–44) и клик по точкам на круговой схеме для точечного коэффициента."
      >
        <div className="surface-panel field-stack" style={{ gap: 14 }}>
          <div className="toolbar-row">
            <div className="field-stack" style={{ gap: 2 }}>
              <Typography styleType="subtitle-1" weight="bold">
                Секторный профиль и интерактивный выбор точек
              </Typography>
              <Typography styleType="caption-1">
                Задайте угловые секторы (0°–360°) или кликните по конкретной точке на схеме для индивидуального коэффициента
              </Typography>
            </div>
            <div className="toolbar-group">
              <Button
                htmlType="button"
                styleType="secondary"
                size="s"
                beforeContent={<PlusIconM />}
                onClick={() =>
                  setSectors((prev) => [
                    ...prev,
                    { id: Date.now(), name: `Сектор ${prev.length + 1}`, start_deg: 0, end_deg: 45, factor: 1.0 },
                  ])
                }
              >
                Добавить сектор
              </Button>
              <Button
                htmlType="button"
                styleType="primary"
                size="s"
                disabled={!coverageValid}
                beforeContent={<CheckIconM />}
                onClick={() => setSavedMsg('Настройки скоростей по ПВ, угловых секторов и точечных переопределений сохранены.')}
              >
                Сохранить и пересчитать
              </Button>
            </div>
          </div>

          {!coverageValid ? (
            <InlineMessage
              status="error"
              type="colorful"
              closable={false}
              text={`Суммарное покрытие секторов: ${coverageSum.toFixed(0)}° (должно быть ровно 360° без разрывов и наложений).`}
            />
          ) : null}

          <div className="two-col-grid">
            <div className="table-scroll-x">
              <Table<SectorItem>
                cols={sectorCols}
                data={sectors}
                keyName="id"
                hiddenHeader
                hiddenFooter
                size="s"
                width="100%"
              />
            </div>

            <div className="field-stack" style={{ gap: 10 }}>
              <div className="toolbar-row">
                <div className="toolbar-group" style={{ gap: 8 }}>
                  <Typography styleType="caption-1" weight="semibold">
                    Число точек N:
                  </Typography>
                  <Selector
                    size="s"
                    width={120}
                    value={String(previewN)}
                    items={[8, 12, 16, 20, 24, 36, 44].map((n) => ({ label: `N = ${n}`, value: String(n) }))}
                    onChange={(v) => {
                      const nextN = Number(v)
                      setPreviewN(nextN)
                      setSelectedPt(1)
                    }}
                  />
                </div>
                <div className="toolbar-group" style={{ gap: 6 }}>
                  <Typography styleType="caption-1">Смещение полшага</Typography>
                  <Switch checked={halfStep} onChange={(e) => setHalfStep(e.target.checked)} />
                </div>
              </div>

              <div className="sector-svg-wrap">
                <svg width={206} height={212} viewBox="0 0 210 216" aria-label="Интерактивная схема точек">
                  <circle cx={105} cy={112} r={62} fill="none" stroke="#cbd5e1" strokeWidth="10" strokeOpacity="0.3" />
                  <line x1={105} y1={34} x2={105} y2={190} stroke="#e2e8f0" strokeWidth="1" />
                  <line x1={27} y1={112} x2={183} y2={112} stroke="#e2e8f0" strokeWidth="1" />
                  <text x={105} y={14} textAnchor="middle" fontSize="10" fontWeight="600" fill="#64748b">
                    12ч (0°)
                  </text>
                  {pts.map((p) => {
                    const rad = ((p.angle - 90) * Math.PI) / 180
                    const x = 105 + Math.cos(rad) * 62
                    const y = 112 + Math.sin(rad) * 62
                    const lx = 105 + Math.cos(rad) * 79
                    const ly = 112 + Math.sin(rad) * 79 + 3
                    const isSel = p.ptIndex === selPtObj?.ptIndex
                    const fill = p.isOverride
                      ? '#7c3aed'
                      : p.factor >= 1.4
                        ? '#dc2626'
                        : p.factor >= 0.9
                          ? '#0284c7'
                          : '#16a34a'
                    return (
                      <g
                        key={p.ptIndex}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setSelectedPt(p.ptIndex)}
                      >
                        <circle
                          cx={x}
                          cy={y}
                          r={isSel ? 7 : previewN > 24 ? 3.5 : 5}
                          fill={fill}
                          stroke={isSel ? '#111827' : '#ffffff'}
                          strokeWidth={isSel ? 2.2 : 1.2}
                        />
                        {previewN <= 16 || isSel ? (
                          <text x={lx} y={ly} textAnchor="middle" fontSize="8.5" fill="currentColor" fontWeight={isSel ? '700' : '400'}>
                            Т.{p.ptIndex}
                          </text>
                        ) : null}
                      </g>
                    )
                  })}
                  <text x={105} y={109} textAnchor="middle" fontSize="11" fontWeight="700" fill="currentColor">
                    N = {previewN}
                  </text>
                  <text x={105} y={123} textAnchor="middle" fontSize="9" fill="#64748b">
                    Клик по точке
                  </text>
                </svg>

                {selPtObj ? (
                  <div className="field-stack" style={{ gap: 6, flex: 1, minWidth: 185 }}>
                    <Typography styleType="subtitle-2" weight="bold">
                      Точка Т.{selPtObj.ptIndex} ({selPtObj.angle}°)
                    </Typography>
                    <Typography styleType="caption-1">
                      Сектор: <b>{selPtObj.sectorName}</b>
                    </Typography>
                    <Typography styleType="caption-1">
                      Итоговая скорость (при 4.5 мм/г): <b>{(globalRate * selPtObj.factor).toFixed(2)} мм/год</b>
                    </Typography>
                    <div className="modal-field">
                      <span className="modal-field__label">
                        Коэффициент точки {selPtObj.isOverride ? '(переопределён кликом)' : '(из сектора)'}
                      </span>
                      <div className="toolbar-group" style={{ gap: 6 }}>
                        <InputNumber
                          size="s"
                          wrapperStyle={{ width: 96 }}
                          value={selPtObj.factor}
                          min={0}
                          max={5}
                          step={0.1}
                          precision={1}
                          onChange={(v) => {
                            if (typeof v !== 'number') return
                            setPointOverrides((prev) => ({ ...prev, [`${previewN}:${selPtObj.ptIndex}`]: v }))
                          }}
                        />
                        {selPtObj.isOverride ? (
                          <Button
                            htmlType="button"
                            styleType="link"
                            size="xs"
                            onClick={() =>
                              setPointOverrides((prev) => {
                                const next = { ...prev }
                                delete next[`${previewN}:${selPtObj.ptIndex}`]
                                return next
                              })
                            }
                          >
                            Сбросить к сектору
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </DiffBox>
    </div>
  )
}

/* =========================================================
   4. EQUIPMENT VIEW (п. 6, 3d, 5b бандажи видны здесь)
   ========================================================= */
export const EquipmentView: React.FC<{ pipes: MockPipe[]; showDiff: boolean }> = ({
  pipes,
  showDiff,
}) => {
  const cols: TableColProps<MockPipe>[] = [
    { name: 'pipeline', title: 'Пульповод', width: 170 },
    { name: 'picket', title: 'Пикет', width: 140 },
    {
      name: 'label',
      title: 'Объект',
      width: 150,
      render: (v, r) => (
        <div className="toolbar-group" style={{ gap: 6 }}>
          <b>{String(v)}</b>
          {r.is_bandage ? (
            <Tag.StatusTag status="neutral" variant="outline" size="s" closable={false}>
              Бандаж (скрыт в Матрице)
            </Tag.StatusTag>
          ) : null}
        </div>
      ),
    },
    { name: 'group_code', title: 'Группа', width: 80 },
    {
      name: 'repairs',
      title: 'История замен и разворотов (М / Р)',
      render: (_, r) => r.repairs.join(' · ') || '—',
    },
  ]

  return (
    <div className="surface-panel field-stack" style={{ gap: 12 }}>
      <div className="toolbar-row">
        <div className="field-stack" style={{ gap: 2 }}>
          <Typography styleType="title-3" weight="bold">
            Справочник оборудования
          </Typography>
          <Typography styleType="caption-1">
            Создание объектов перенесено исключительно сюда; сохранена естественная нумерация (ПВ 1 → ПВ 2 → ПВ 10) и пронумерованные бандажи
          </Typography>
        </div>
        <div className="toolbar-group">
          <DiffPill
            show={showDiff}
            kind="changed"
            label="Бандажи №1/№2 + нумерация"
            refCode="п. 3c, 3d, 5b"
            was="Бандажи слипались в 1 запись «Бандаж», ПВ 10 шёл раньше ПВ 2, добавление было и в Матрице."
            now="Бандажи пронумерованы («Бандаж №1», «Бандаж №2») и видны здесь (скрыты в Матрице); порядок строго числовой."
          />
          <Button htmlType="button" styleType="primary" size="m" beforeContent={<PlusIconM />}>
            Добавить объект
          </Button>
        </div>
      </div>

      <div className="table-scroll-x">
        <Table<MockPipe>
          cols={cols}
          data={pipes}
          keyName="id"
          hiddenHeader
          hiddenFooter
          size="s"
          width="100%"
        />
      </div>
    </div>
  )
}
