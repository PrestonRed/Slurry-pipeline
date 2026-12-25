# Tasks: Доработка MVP по замечаниям заказчика (Раунд 1: 15–24.12.2026)

**Input**: Design documents from `specs/002-customer-feedback-v1/` (`plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/ipc-api.md`, `quickstart.md`)  
**Prerequisites**: `plan.md`, `spec.md`, `data-model.md`, `contracts/ipc-api.md`, `checklists/requirements.md` (16/16 PASS)

---

## Format: `[ID] [P?] [Story?] Description with exact file path`

- **[P]**: Can run in parallel (different files, no incomplete dependencies)
- **[Story]**: Maps directly to User Stories in `spec.md` (`US1`..`US5`)
- Constrained fields explicitly cite `data-model.md` with exact `Entity.field` identifiers.

---

## Phase 1: Setup (Schema Migration & Shared DTO Contracts)

**Purpose**: Forward-only SQLite schema migration `003_feedback_v1.sql` and shared `snake_case` DTO extensions required by all user stories.

- [ ] T001 Author forward-only SQLite migration `app/electron/migrations/003_feedback_v1.sql` and register it in `app/electron/migrations/runner.ts`, enforcing `data-model.md` constraints for `criticality_groups.emergency_thickness_mm`, `criticality_groups.replace_thickness_mm`, `criticality_groups.turn_thickness_mm`, `pipe_statuses.reference_date`, `pipe_statuses.is_emergency`, `pipe_statuses.has_negative_dynamics`, `pipe_statuses.approaching_action`, `pipe_statuses.next_action_code`, `pipe_statuses.due_date_iso`, `pipe_statuses.due_date`, `pipe_statuses.limiting_point_index`, `pipe_statuses.last_measured_at`, `pipe_statuses.last_measured_min_mm`, `pipe_statuses.projected_points_json`, `pipelines.created_by_upload_log_id`, `lines.created_by_upload_log_id`, `pickets.created_by_upload_log_id`, `pipes.created_by_upload_log_id`, `repair_records.created_by_upload_log_id`, `wear_sector_point_overrides.points_count`, `wear_sector_point_overrides.point_index`, `wear_sector_point_overrides.factor`, and `wear_sector_point_overrides.updated_at`, plus indexes on upload provenance columns
- [ ] T002 [P] Extend shared `snake_case` DTOs (`CriticalityGroupDto`, `PipeStatusDto`, `MatrixKpiDto`, `Forecast24mBucketDto`, `MatrixPipelineNodeDto`, `MatrixLineNodeDto`, `MatrixPicketNodeDto`, `ProjectedPointDto`, `ProjectedProfileDto`, `PipePassportDto`, `WearConfigDto`, `WearSectorPointOverrideDto`) in `app/src/domain/types.ts` per `contracts/ipc-api.md`
- [ ] T003 [P] Add integration tests verifying `003_feedback_v1.sql` migration, default emergency threshold backfill, `CHECK` constraints, and `wear_sector_point_overrides` primary key in `app/tests/integration/migrations.test.ts`

---

## Phase 2: Foundational (Pure Calculation Core Refactoring & Date-Fresh Recalculation)

**Purpose**: Split and extend the deterministic calculation core (keeping all modules ≤ 600 lines) and guarantee date-fresh recalculation across all stories.

**⚠️ CRITICAL**: Must complete before User Stories 1–5 begin.

- [ ] T004 Extract pure geometry, sector/point-override lookup (`data-model.md` `wear_sector_point_overrides.points_count`, `wear_sector_point_overrides.point_index`, `wear_sector_point_overrides.factor`, `wear_sector_profiles.start_deg`, `wear_sector_profiles.end_deg`, `wear_sector_profiles.factor`), CR-1 angles, CR-5 features, CR-6 OLS/180° turn alignment, CR-4 forecast deviations, and post-install negative-dynamics detection (`fact > prev`) into `app/src/domain/calcGeometry.ts`
- [ ] T005 Refactor `evaluatePipeStatus` in `app/src/domain/calcEngine.ts` (≤ 450 lines) to compute and populate `data-model.md` fields `pipe_statuses.reference_date`, `pipe_statuses.is_emergency`, `pipe_statuses.has_negative_dynamics`, `pipe_statuses.approaching_action`, `pipe_statuses.next_action_code`, `pipe_statuses.due_date_iso`, `pipe_statuses.due_date` (`ММ.ГГГГ` or `'—'`), `pipe_statuses.limiting_point_index`, `pipe_statuses.last_measured_at`, `pipe_statuses.last_measured_min_mm`, and `pipe_statuses.projected_points_json`
- [ ] T006 [P] Add `naturalCompareRu` (natural numeric collation for ПВ/Линия/Пикет/Труба), `parseLengthCell`, and extended `parseExcelDate` formats to `app/src/domain/normalization.ts`
- [ ] T007 Update `app/electron/dao/measurementDao.ts`, `app/electron/dao/dictionaryDao.ts`, `app/electron/services/recalculationService.ts`, and `app/electron/services/starterSeed.ts` to persist/read all extended `pipe_statuses` columns, pass `wear_sector_point_overrides` into `calcEngine`, add `ensureFreshForToday()`, and remove the hardcoded `'2026-12-10'` seed date
- [ ] T008 [P] Add unit tests covering emergency threshold detection, negative dynamics (including post-install reset and 180° turn alignment), replace/turn approaching split, `due_date_iso` formatting, `projected_points` & `limiting_point_index`, point-override precedence, and `naturalCompareRu` in `app/tests/unit/calcEngine.test.ts` and `app/tests/unit/normalization.test.ts`

**Checkpoint**: Foundation ready — schema `003`, pure calculation core, natural sorting helper, and date-fresh recalculation are verified.

---

## Phase 3: User Story 1 — Обновлённая KPI-сводка, порог аварийности и 24-месячная диаграмма прогноза (Priority: P1) 🎯 MVP

**Goal**: Deliver the 5 customer-defined KPI cards (replace+emergency, turn, operate+approaching replace/turn in horizon `N`, measurement error+negative dynamics, current-year measurement coverage excluding non-measurable/bandages), remove «По истории замеров», add the 24-month grouped forecast bar chart, and add configurable emergency thresholds for К-1..К-3.

**Independent Test**: Edit emergency thresholds & horizon `N` in «Толщины и уровни», verify `emergency ≤ replace ≤ turn` validation, open «Матрица состояния» and verify all 5 KPI cards, filter clicks, absence of «По истории замеров», and 24-month «Разворот / Замена» chart totals (with overdue folded into M0).

- [ ] T009 [US1] Implement `emergency_thickness_mm` validation (`data-model.md` `criticality_groups.emergency_thickness_mm`, `criticality_groups.replace_thickness_mm`, `criticality_groups.turn_thickness_mm`) in `app/electron/services/dictionaryService.ts` and update Zod schemas for `dict:saveThresholds` in `app/electron/main/ipc/registerHandlers.ts`
- [ ] T010 [US1] Implement the 5-card `MatrixKpiDto` aggregation (including current-year coverage on measurable non-bandage pipes and dynamic `alert_horizon_label`), `forecast_24m` 24-month bucket computation (folding overdue pipes into M0), and `due_month` / `due_action` cross-filtering in `app/electron/services/equipmentService.ts` and `matrix:getOverview` Zod schema in `app/electron/main/ipc/registerHandlers.ts`
- [ ] T011 [P] [US1] Add «Аварийная, мм» editable column and live `emergency ≤ replace ≤ turn` validation banner to `app/src/renderer/pages/thresholds/ThresholdsPage.tsx`
- [ ] T012 [P] [US1] Redesign `app/src/renderer/entities/matrix/KpiCardGrid.tsx` to render the 5 customer KPI cards (with secondary metrics for emergency, approaching replace/turn in X мес., negative dynamics, and current-year coverage `%` + `X из Y`) and remove «По истории замеров»
- [ ] T013 [P] [US1] Create collapsible interactive 24-month grouped bar chart component using crisp native `svs-react-ui` typography (no scaled SVG fonts), hide/show toggle with persisted collapsed state + compact summary bar, hover popovers, interactive legend series highlight/toggle («Разворот» / «Замена»), and click-on-month selection callback in `app/src/renderer/entities/matrix/ForecastChart24m.tsx`
- [ ] T014 [US1] Integrate `KpiCardGrid`, collapsible interactive `ForecastChart24m` wired to Matrix `due_month`/`due_action` cross-filtering with active month filter chip & reset button, updated filter tabs (`Все`, `Замена`, `Разворот`, `Эксплуатация`, `Ошибка замеров`, `Без замера в текущем году`), and updated `slurryClient` types in `app/src/renderer/shared/api/slurryClient.ts` and `app/src/renderer/pages/matrix/MatrixPage.tsx`

**Checkpoint**: User Story 1 independently verifiable via automated tests and «Толщины и уровни» → «Матрица состояния» flow.

---

## Phase 4: User Story 2 — Упрощённая матрица состояния, естественная нумерация, сквозной срок ТОиР и политика бандажей (Priority: P1)

**Goal**: Remove «Действия» column, «Добавить объект» button, and criticality sort selector from «Матрица состояния»; enforce natural numeric sorting across all 4 levels in Matrix and Equipment; inherit earliest child `ММ.ГГГГ` due date upward; hide bandages in Matrix by default while preserving them in «Оборудование».

**Independent Test**: Load pipelines `ПВ 1..ПВ 10`, pickets `ПК 0..ПК 10`, pipes `1,0,1..1,0,10` plus bandages; verify clean Matrix toolbar/table, clickable pipe label opening Passport, numeric ordering, upward `ММ.ГГГГ` (or `—`) due date inheritance, and hidden bandages in Matrix vs visible in «Оборудование».

- [ ] T015 [US2] Update `aggregateStatus`, `groupIntoTree`, and `getMatrixOverview` in `app/electron/services/equipmentService.ts` to compute inherited earliest `due_date_iso` / `due_date` (`ММ.ГГГГ` or `'—'`) on Picket/Line/Pipeline nodes, sort all 4 hierarchy levels with `naturalCompareRu`, exclude `is_bandage = true` pipes from Matrix by default (`show_bandages = false`), and remove `sort_by` from `matrix:getOverview` Zod schema in `app/electron/main/ipc/registerHandlers.ts`
- [ ] T016 [US2] Simplify `app/src/renderer/pages/matrix/MatrixPage.tsx` (≤ 400 lines after passport extraction in US3): remove «Действия» column, «Добавить объект» button, and criticality sort `Selector`; make level 0–2 first-column cells toggle expand/collapse, make pipe labels clickable links opening Passport, and display inherited `due_date` (`ММ.ГГГГ` or `—`) on all levels
- [ ] T017 [P] [US2] Sync natural numeric sorting display and update «Ремонты» label to «История замен и разворотов (М / Р)» in `app/src/renderer/pages/equipment/EquipmentPage.tsx`

**Checkpoint**: User Story 2 independently verifiable across Matrix and Equipment screens.

---

## Phase 5: User Story 3 — Прозрачный Паспорт трубы: прогноз на текущую дату, объяснимая мин. толщина и встроенные атрибуты (Priority: P1)

**Goal**: Extract Pipe Passport into dedicated FSD `widget` + `feature` modules, default to current-date projected profile and table, clearly separate forecast min thickness (with limiting point `Т.k` and rate `V_k`) from latest raw measurement min thickness, embed inline attributes editing inside the Passport Drawer, and rename «История ремонтов» to «История замен и разворотов (М / Р)».

**Independent Test**: Click a pipe in Matrix → Passport opens in «Прогноз на текущую дату (ДД.ММ.ГГГГ)» mode matching `projected_min_mm` with diagram & table to `±0,01 мм`, switches cleanly to historical measurements for CR-3 point editing, and saves attribute changes inline without a popup modal.

- [ ] T018 [US3] Update `MeasurementService.getPipePassport` in `app/electron/services/measurementService.ts`, `EquipmentService.updatePipe` in `app/electron/services/equipmentService.ts`, `equipment:updatePipe` Zod schema in `app/electron/main/ipc/registerHandlers.ts`, `app/electron/preload/index.ts`, and `app/src/renderer/shared/api/slurryClient.ts` to run `ensureFreshForToday()`, return `ProjectedProfileDto`, and accept full inline pipe attributes (`latitude`, `longitude`, `custom_period_months`, flags, `add_repair_raw`)
- [ ] T019 [P] [US3] Update `app/src/renderer/entities/pipe/PolarSectionSvg.tsx` to render both projected current-date points (highlighting the limiting point `Т.k`) and historical measurement points
- [ ] T020 [P] [US3] Create inline attributes & «История замен и разворотов (М / Р)» form component in `app/src/renderer/features/edit-pipe-attributes/PipeAttributesForm.tsx` (with explanatory tooltip on `М`/`Р`/`Р/П`) and update label wording in `app/src/renderer/features/manage-equipment/HierarchyObjectModal.tsx`
- [ ] T021 [US3] Create `app/src/renderer/widgets/pipe-passport/PipePassportDrawer.tsx` (≤ 500 lines) with tabs («Профиль и замеры» / «Атрибуты и ремонты»), default «Прогноз на текущую дату (ДД.ММ.ГГГГ)» mode showing transparent forecast vs last-measurement min thickness + limiting point `Т.k` / `V_k`, historical measurement selector with CR-3 editing, and connect it in `app/src/renderer/pages/matrix/MatrixPage.tsx` (removing the popup Attributes modal from MatrixPage)

**Checkpoint**: User Story 3 independently verifiable; `MatrixPage.tsx` and `PipePassportDrawer.tsx` both strictly ≤ 600 lines.

---

## Phase 6: User Story 4 — Устойчивый импорт цеховых Excel, полный отчёт пропусков, откат загрузки и шаблон для подрядчиков (Priority: P1)

**Goal**: Fix all 5 shop-floor Excel parser defects (dateCol priority, non-merged date inheritance, length warning instead of skip, multi-row/numeric point headers, year repair columns `22г.`/`23г.`, sequential `Бандаж №1, №2…`), provide paginated full view & export of skipped rows, implement transactional upload rollback with preview modal, and add contractor Excel template download.

**Independent Test**: Download template → re-import with 0 skipped rows; import tricky shop-floor file with multiple bandages, non-merged dates, `22г.`/`23г.` columns, and `> 20` bad rows → verify full pipe import, sequential bandages, paginated + exported skipped rows; delete upload → verify preview modal counts and full transactional rollback.

- [ ] T022 [US4] Implement strict deterministic `strict_v2` Excel parser/validator per `contracts/excel-template-v2.md` (Sheet 1 `Инструкция` skipped cleanly, Sheet 2+ strict columns `A..K` + `Т. 1…Т. N`, reject merged data cells, enforce `Тип объекта` enum & per-row `Дата замера`) alongside hardened `legacy_compat` mode (dateCol `'дата'` priority over `'замер'`, non-merged block date inheritance with warning, `parseLengthCell` warning without dropping valid rows, 2-row & numeric `1..N` point headers, year-header repair columns `22г.`/`23г.`, deterministic per-picket `Бандаж №1, №2…` numbering) in `app/src/domain/excelParser.ts`
- [ ] T023 [P] [US4] Add unit tests covering both `strict_v2` deterministic template validation (Sheet 1 `Инструкция`, strict headers, merged-cell rejection, `Тип объекта` mapping) and `legacy_compat` parser improvements (`dateCol` collision, non-merged dates, invalid/large length warning, 2-row numeric headers, `22г.`/`23г.` repair columns, sequential `Бандаж №1`/`Бандаж №2`) in `app/tests/unit/excelParser.test.ts`
- [ ] T024 [US4] Implement upload provenance tagging (`data-model.md` `measurements.upload_log_id`, `pipelines.created_by_upload_log_id`, `lines.created_by_upload_log_id`, `pickets.created_by_upload_log_id`, `pipes.created_by_upload_log_id`, `repair_records.created_by_upload_log_id`), `import_mode` routing, `previewDeleteUpload`, transactional `deleteUpload` (with audit record & recalculation of remaining pipes), `exportSkippedRows` (`.xlsx`/`.csv`), and `downloadTemplate` (strict v2 `.xlsx` with Sheet 1 `Инструкция` and Sheet 2 `ПВ 1` + Data Validation dropdowns per `contracts/excel-template-v2.md`) in `app/electron/dao/equipmentDao.ts`, `app/electron/dao/measurementDao.ts`, and `app/electron/services/excelImportService.ts`
- [ ] T025 [US4] Wire `import_mode` on `import:runExcelImport` plus `import:previewDeleteUpload`, `import:deleteUpload`, `import:exportSkippedRows`, and `import:downloadTemplate` with Zod validation, OS save dialogs, and RBAC (`editor+` on delete) in `app/electron/main/ipc/registerHandlers.ts`, `app/electron/preload/index.ts`, and `app/src/renderer/shared/api/slurryClient.ts`
- [ ] T026 [US4] Update `app/src/renderer/pages/excel-upload/ExcelUploadPage.tsx` with: «Скачать шаблон Excel (v2)» button, interactive «Структура шаблона v2» preview modal (Sheet 1 «Инструкция» / Sheet 2 «ПВ 1»), `strict_v2` / `legacy_compat` import mode selector, full paginated «Пропущенные строки» table (composite unique key `${sheet_name}:${row_number}` + «Показаны X–Y из N» counter + «Выгрузить все пропущенные» button), and «Удалить» action in Upload Journal with preview confirmation modal

**Checkpoint**: User Story 4 independently verifiable; template round-trip, skipped export, and upload rollback all work end-to-end.

---

## Phase 7: User Story 5 — Ставки износа по каждому пульповоду и гибкий редактор секторного профиля (Priority: P2)

**Goal**: Enable per-pipeline (plus line/picket/pipe) base wear rate configuration in «Износ и профили» and build a full angular sector editor (`От °` — `До °`, `k`, `0°–360°` validation, presets) with variable `N` (`8–44`) SVG preview and interactive click-to-configure point overrides.

**Independent Test**: Configure distinct wear rates for ПВ 1 and ПВ 2, create 6 custom sectors covering `0°–360°`, switch preview `N` across 8/16/24, click specific points on the SVG circle to assign factors, save, and confirm updated `V_i` in Pipe Passports.

- [ ] T027 [US5] Extend `DictionaryService.getWearConfig` and `DictionaryService.saveWearConfig` in `app/electron/services/dictionaryService.ts` (plus `dict:saveWearConfig` Zod schema in `app/electron/main/ipc/registerHandlers.ts`) to return all pipelines + `available_point_counts` + `point_overrides`, validate full non-overlapping `0°–360°` coverage on `data-model.md` `wear_sector_profiles.start_deg`, `wear_sector_profiles.end_deg`, `wear_sector_profiles.factor`, and persist/validate `wear_sector_point_overrides.points_count`, `wear_sector_point_overrides.point_index`, `wear_sector_point_overrides.factor`, `wear_sector_point_overrides.updated_at`
- [ ] T028 [P] [US5] Create `app/src/renderer/features/edit-wear-sectors/SectorProfileEditor.tsx` (≤ 450 lines): arbitrary angular sector rows (Add/Edit/Delete + presets + `0°–360°` validation message) and interactive circular SVG preview supporting variable `N` (`8..44`) where clicking any point `Т.i` inspects its angle/rate and assigns a sector or point-level multiplier override
- [ ] T029 [US5] Update `app/src/renderer/pages/wear-profiles/WearProfilesPage.tsx` (≤ 450 lines) to add editable per-pipeline wear rate table (global default + per-PV inline `InputNumber` + inherited/custom badge + reset button), cascade override add/delete for Line/Picket/Pipe, and embed `SectorProfileEditor` submitting full `overrides`, `sectors`, and `point_overrides`

**Checkpoint**: All 5 User Stories independently functional and compliant with module size limits.

---

## Phase 8: Polish, Integration Tests, SVS UI Kit Audit & Portable Build

**Purpose**: End-to-end integration test coverage, strict typecheck, SVS UI Kit MCP compliance verification, visual QA, and portable Windows `.exe` rebuild.

- [ ] T030 [P] Add integration tests covering 5-card KPI & current-year coverage, 24-month chart with overdue M0, upward `due_date_iso` inheritance, automatic date-fresh recalculation, upload rollback preview + delete + manual edit preservation, template round-trip import, per-pipeline wear overrides, and `wear_sector_point_overrides` in `app/tests/integration/services.test.ts`
- [ ] T031 Run `npm --prefix app run typecheck` and `npm --prefix app run test:coverage` verifying all unit & integration tests pass, domain coverage ≥ 80%, and every modified source file is ≤ 600 lines
- [ ] T032 Execute SVS UI Kit MCP workflow (`get_visual_qa_checklist` + `review_ui_kit_usage` on `app/src/renderer/`) verifying `status: "pass"`, `0` high/medium findings, `0` `.svs-*` private selectors, and `0` `svs-react-ui/dist/src` imports; verify desktop/tablet/mobile & light/dark themes
- [ ] T033 Run `npm --prefix app run build` and `npm --prefix app run dist:portable`, execute all scenarios in `specs/002-customer-feedback-v1/quickstart.md`, and update `README.md` with the new features (template export, upload rollback, emergency thresholds, 24m chart)

---

## Dependencies & Execution Order

### Phase Dependencies
- **Phase 1 (T001–T003)**: Starts immediately (schema migration `003_feedback_v1.sql` + shared DTOs).
- **Phase 2 (T004–T008)**: Depends on Phase 1 — BLOCKS all user stories (`calcGeometry.ts`, `calcEngine.ts`, `normalization.ts`, DAOs, `ensureFreshForToday()`).
- **Phases 3–7 (US1–US5)**: All depend on Phase 2 completion.
  - `US1` (T009–T014), `US2` (T015–T017), `US3` (T018–T021) share `MatrixPage.tsx` — execute `US3` extraction (`PipePassportDrawer.tsx`) alongside or right after `US1`/`US2` to keep `MatrixPage.tsx` clean and ≤ 400 lines.
  - `US4` (T022–T026) and `US5` (T027–T029) touch independent pages/services and can run fully in parallel with `US1–US3`.
- **Phase 8 (T030–T033)**: Depends on Phases 3–7 completion.

### Parallel Opportunities
- **Phase 1**: `T002` (DTOs) and `T003` (migration tests) can run in parallel after `T001`.
- **Phase 2**: `T006` (`normalization.ts`) and `T008` (unit tests) can run in parallel with `T004`/`T005`/`T007`.
- **US1**: `T011` (`ThresholdsPage`), `T012` (`KpiCardGrid`), and `T013` (`ForecastChart24m`) can run in parallel.
- **US3**: `T019` (`PolarSectionSvg`) and `T020` (`PipeAttributesForm`) can run in parallel before `T021` (`PipePassportDrawer`).
- **US4 & US5**: Entire `US4` (Excel parser/rollback/template) and `US5` (Wear profiles & sector editor) streams can run in parallel once Phase 2 completes.

### Implementation Strategy
- **Incremental Delivery**: Complete Phases 1–2 → deliver `US1 + US2 + US3` (complete revamped Matrix + Passport + Thresholds) → deliver `US4` (hardened Excel import + rollback + template) → deliver `US5` (per-pipeline rates + flexible sector editor) → run Phase 8 quality gates and portable `.exe` build.
