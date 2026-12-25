# Implementation Plan: Доработка MVP по замечаниям заказчика (Раунд 1: 15–24.12.2026)

**Branch**: `002-customer-feedback-v1` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification [spec.md](./spec.md) + approved consolidated review analysis + Constitution `v1.2.0` + existing Electron Portable MVP codebase in `app/`.

---

## Summary

Реализовать полный пакет доработок и исправлений по итогам первого раунда приёмки прототипа заказчиком (`Комменты 15122026.docx` и встреча 24.12.2026) поверх базового портативного Electron MVP (`001-mvp-wear-control`):

1. **Расчётное ядро и БД (`003_feedback_v1.sql`)**: добавить аварийный порог толщины (`emergency_thickness_mm`) для К-1..К-3, флаг отрицательной динамики (`last > prev`), раздельный прогноз приближения замен/разворотов в горизонте `N`, хронологический `due_date_iso` (`ММ.ГГГГ`), автоматическую свежесть прогноза на текущую календарную дату (`reference_date`), прогнозный профиль точек для паспорта и точечные переопределения секторного профиля для переменного `N`.
2. **Импорт Excel, откат загрузок и шаблон**: исправить 5 дефектов парсера цеховых таблиц (`dateCol`, необъединённые даты блока, длина трубы, двухстрочные шапки, колонки `22г.`/`23г.`, уникальная нумерация бандажей `Бандаж №1…`), добавить полный просмотр и экспорт пропущенных строк, транзакционное удаление загруженного файла с данными (`created_by_upload_log_id` + `measurements.upload_log_id`) и генерацию стандартного шаблона `.xlsx` для подрядчиков.
3. **Фронтенд FSD v2.1 на `svs-react-ui@13.5.0`**: переработать 5 KPI-плашек, добавить 24-месячную столбчатую диаграмму прогноза, упростить матрицу (убрать «Действия», «Добавить объект», сортировку по критичности; естественная числовая сортировка; скрытие бандажей по умолчанию), перевести Паспорт трубы на прогноз на текущую дату со встроенными атрибутами и переименованной «Историей замен и разворотов (М / Р)», а также реализовать пообъектный редактор скорости износа по пульповодам и гибкий редактор угловых секторов и точек на схеме. Декомпозировать переросшие 600 строк модули (`MatrixPage.tsx`, `calcEngine.ts`).

---

## Technical Context

**Language/Version**: TypeScript 5.7+ (strict mode, no `enum`), Node.js 20+  
**Primary Dependencies**: Electron 35+, React 18.3, Vite 6, `svs-react-ui@13.5.0` (vendored `.tgz`), `sql.js` (WASM SQLite 3), `exceljs`, `zod`, `electron-builder` (`portable` + `dir`)  
**Storage**: Portable local SQLite database `./data/pulpopipes.db` with forward-only SQL migration `003_feedback_v1.sql` (`schema_migrations`)  
**Testing**: Vitest + `@vitest/coverage-v8` (≥ 80% coverage on domain calc core & Excel parser; in-memory SQLite integration tests for migrations, rollback, services & IPC) + SVS UI Kit MCP (`get_context_for_task`, `get_reading_route`, `get_visual_qa_checklist`, `review_ui_kit_usage`)  
**Target Platform**: Windows 10/11 (x64) portable desktop executable  
**Project Type**: Incremental enhancement of existing Electron + React FSD v2.1 workspace (`app/`)  
**Performance Goals**: Matrix overview + 24m chart render ≤ 3s (`SC-001`); Passport open with current-date projection ≤ 1s; Upload rollback atomic and < 5s for 1,000 rows  
**Constraints**: All source modules ≤ 600 lines (decompose `MatrixPage.tsx` and `calcEngine.ts`); zero `.svs-*` private selectors; zero `svs-react-ui/dist/src` imports; parameterized SQL only; Zod validation on all IPC channels; Russian business UI (`DD.MM.YYYY` / `ММ.ГГГГ`)  
**Scale/Scope**: Up to 25 pipelines, 12,500 pipes, 8–44 measurement points per pipe, 5 affected screens (`MatrixPage`, `ExcelUploadPage`, `ThresholdsPage`, `WearProfilesPage`, `EquipmentPage`)

---

## Constitution Check

*Evaluated against `.specify/memory/constitution.md` v1.2.0 (pre-design and re-checked post-Phase 1 design).*

| Principle | Status | Verification / Notes |
|---|---|---|
| **I. SDD & Reference Data Fidelity** | **PASS** | Emergency thresholds, sector intervals, point overrides, and cascade rates remain 100% database-driven (`NFR-7`); adds contractor template download and batch rollback. |
| **II. Deterministic Isolated Calculation Core** | **PASS** | All new logic (emergency flag, negative dynamics, replace/turn approaching split, `due_date_iso`, `projected_points`, point overrides) stays pure in `app/src/domain/` (`calcGeometry.ts` + `calcEngine.ts`) with zero DB/UI/Electron imports. |
| **III. Strict Layered Architecture (Electron Portable)** | **PASS** | Uses forward-only migration `003_feedback_v1.sql`, thin Zod-validated IPC handlers, service-layer transactions/RBAC, and explicitly decomposes `MatrixPage.tsx` (825 → < 450 lines) and `calcEngine.ts` (610 → < 450 lines) to enforce the ≤ 600-line limit. |
| **IV. Frontend Architecture & SVS UI Kit** | **PASS** | Strictly FSD v2.1 (`pages` → `widgets` → `features` → `entities` → `shared`), public `svs-react-ui@13.5.0` exports only, full SVS UI Kit MCP workflow required before completion. |
| **V. Security & Zero-Secret Hygiene** | **PASS** | RBAC `editor+` enforced on `import:deleteUpload`, `equipment:updatePipe`, `dict:save*`; Zod schemas validate all new IPC payloads; no secrets or local paths added to Git. |
| **VI. Observability, Errors & Quality Gates** | **PASS** | Unified Russian `AppErrorDto`, audit trail on `excel_import_delete` and dictionary saves, unit + integration regression tests covering every customer finding (`FB-01…FB-22`), ≥ 80% domain coverage. |
| **VII. Phased Delivery & Portable Packaging** | **PASS** | Aligned with `constitution.md` v1.2.0 Stage 1 MVP scope (KPI panel, 24m chart, template download, rollback); geo-map (SARKS) documented for Stage 2/3. |

**Gate Result**: **PASS** (Zero violations; Complexity Tracking table empty).

---

## Project Structure

### Documentation (this feature)

```text
specs/002-customer-feedback-v1/
├── spec.md                  # Customer review delta specification (FR-036..FR-054, US1..US5)
├── plan.md                  # This implementation plan
├── research.md              # Phase 0 architectural & algorithmic decisions
├── data-model.md            # Phase 1 SQLite schema delta (migration 003_feedback_v1.sql)
├── quickstart.md            # Phase 1 E2E verification scenarios & quality gates
├── contracts/
│   ├── ipc-api.md               # Phase 1 updated & new Electron IPC contracts
│   └── excel-template-v2.md     # Phase 1 strict deterministic Excel template v2 contract (Sheet 1 Инструкция, Sheet 2+ data)
├── checklists/
│   └── requirements.md      # Spec quality checklist (16/16 PASS)
├── prototypes/
│   └── v2-customer-feedback-prototype.html # Interactive SVS UI Kit HTML prototype with v1->v2 change highlighting
└── tasks.md                 # Phase 2 dependency-ordered implementation tasks
```

### Source Code Changes (inside existing `app/`)

```text
app/
├── electron/
│   ├── migrations/
│   │   ├── 003_feedback_v1.sql         # NEW: emergency_thickness_mm, pipe_statuses delta, upload provenance, wear_sector_point_overrides
│   │   └── runner.ts                   # Register 003_feedback_v1.sql
│   ├── dao/
│   │   ├── dictionaryDao.ts            # Emergency threshold CRUD, wear_sector_point_overrides CRUD
│   │   ├── equipmentDao.ts             # Upload provenance on create, batch cleanup helpers, bandage listing
│   │   └── measurementDao.ts           # Extended pipe_statuses read/write, upload_log_id persistence, rollback queries, current-year coverage query
│   ├── services/
│   │   ├── recalculationService.ts     # ensureFreshForToday(), pass point_overrides, persist extended pipe_statuses
│   │   ├── equipmentService.ts         # New 5-card MatrixKpiDto, forecast_24m, upward due_date_iso inheritance, natural numeric sort, hide bandages by default
│   │   ├── measurementService.ts       # PipePassportDto with projected_profile + date freshness check
│   │   ├── excelImportService.ts       # Create upload_log upfront, tag created entities, previewDeleteUpload, deleteUpload, exportSkippedRows, downloadTemplate
│   │   ├── dictionaryService.ts        # Validate emergency <= replace <= turn, sector 0..360 coverage, point_overrides
│   │   └── starterSeed.ts              # Remove hardcoded '2026-12-10' date; use current local date
│   ├── main/ipc/registerHandlers.ts    # Zod schemas & handlers for new/updated channels
│   └── preload/index.ts                # Expose new window.slurryApi methods
├── src/
│   ├── domain/
│   │   ├── types.ts                    # Extended snake_case DTOs (MatrixKpiDto, Forecast24mBucketDto, ProjectedProfileDto, WearSectorPointOverrideDto, etc.)
│   │   ├── calcGeometry.ts             # NEW (split from calcEngine.ts <= 600 lines): CR-1 angles, CR-2 sectors & point overrides, CR-5 features, CR-6 OLS & 180-deg turn, CR-4 deviations, negative dynamics
│   │   ├── calcEngine.ts               # Refactored <= 450 lines: evaluatePipeStatus (emergency, approaching_action, due_date_iso, projected_points, limiting_point_index)
│   │   ├── normalization.ts            # parseLengthCell, extended parseExcelDate, naturalCompareRu
│   │   └── excelParser.ts              # Hardened detectHeaders, non-merged date inheritance, year repair cols, multi-row headers, sequential Bandage numbering
│   └── renderer/
│       ├── shared/api/slurryClient.ts  # Typed wrappers for new/updated IPC calls
│       ├── entities/
│       │   ├── matrix/
│       │   │   ├── KpiCardGrid.tsx     # Redesigned 5 KPI cards (replace+emergency, turn, operate+approaching X, measurement error+neg dynamics, current-year coverage)
│       │   │   └── ForecastChart24m.tsx # NEW: 24-month grouped bar chart (Разворот / Замена)
│       │   └── pipe/
│       │       └── PolarSectionSvg.tsx # Support projected profile & clickable point highlight
│       ├── features/
│       │   ├── edit-pipe-attributes/
│       │   │   └── PipeAttributesForm.tsx # NEW: Inline attributes & «История замен и разворотов (М / Р)» form inside Passport
│       │   └── edit-wear-sectors/
│       │       └── SectorProfileEditor.tsx # NEW: Arbitrary degree sectors CRUD + variable N (8..44) interactive SVG point picker
│       ├── widgets/
│       │   └── pipe-passport/
│       │       └── PipePassportDrawer.tsx # NEW (extracted from MatrixPage.tsx): Default current-date forecast mode, transparent min thickness, historical switcher, inline Attributes tab
│       └── pages/
│           ├── matrix/MatrixPage.tsx   # Simplified <= 400 lines: KpiCardGrid + ForecastChart24m + clean tree table (no Actions col, no Add Object, no Sort selector, clickable pipe label, ММ.ГГГГ due date)
│           ├── excel-upload/ExcelUploadPage.tsx # Full paginated skipped rows + export button, Delete Upload modal with preview, Download Template button
│           ├── thresholds/ThresholdsPage.tsx    # Add «Аварийная, мм» column + emergency <= replace <= turn validation
│           ├── wear-profiles/WearProfilesPage.tsx # Per-pipeline wear rate editor + cascade overrides + SectorProfileEditor
│           └── equipment/EquipmentPage.tsx      # Sync «История замен и разворотов (М / Р)» label & natural numeric sorting
└── tests/
    ├── unit/
    │   ├── calcEngine.test.ts          # Tests for emergency, negative dynamics, approaching split, due_date_iso, projected_points, point_overrides
    │   ├── excelParser.test.ts         # Tests for dateCol priority, non-merged dates, bad length warning, 2-row headers, 22г./23г. repair cols, sequential Bandage #1/#2
    │   └── normalization.test.ts       # Tests for parseLengthCell, extended dates, naturalCompareRu
    └── integration/
        ├── migrations.test.ts          # Test 003_feedback_v1.sql migration, backfill & CHECK constraints
        └── services.test.ts            # Test 5-card KPIs, 24m chart, due_date inheritance, date freshness, upload rollback + preview, template round-trip, per-pipeline rates & point overrides
```

**Structure Decision**: Сохраняется существующий единый TypeScript-воркспейс `app/`. Крупные файлы `calcEngine.ts` и `MatrixPage.tsx` целенаправленно декомпозируются на `calcGeometry.ts`, `PipePassportDrawer.tsx`, `PipeAttributesForm.tsx`, `ForecastChart24m.tsx` и `SectorProfileEditor.tsx` для строгого соблюдения FSD v2.1 и лимита ≤ 600 строк на модуль.

---

## Complexity Tracking

Нарушений Конституции нет — раздел оставлен пустым.
