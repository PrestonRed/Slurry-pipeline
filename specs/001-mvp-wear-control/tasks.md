# Tasks: Система контроля и прогнозирования износа пульповодов (Electron Portable MVP)

**Input**: Design documents from `specs/001-mvp-wear-control/` (`plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/ipc-api.md`, `quickstart.md`)  
**Prerequisites**: `plan.md`, `spec.md`, `data-model.md`, `contracts/ipc-api.md`, `checklists/requirements.md` (16/16 PASS)

---

## Format: `[ID] [P?] [Story?] Description with exact file path`

- **[P]**: Can run in parallel (different files, no incomplete dependencies)
- **[Story]**: Maps directly to User Stories in `spec.md` (`US1`..`US6`; `US7` prototypes already completed)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize the standalone `app/` Electron + React + strict TypeScript + `svs-react-ui@13.5.0` portable workspace.

- [X] T001 Create Electron Portable workspace manifest and scripts (`dev`, `build`, `typecheck`, `test`, `test:coverage`, `dist:portable`) in `app/package.json` and copy vendored `svs-react-ui-13.5.0.tgz` into `app/vendor/svs-react-ui-13.5.0.tgz`
- [X] T002 [P] Configure strict TypeScript (`no enum`, path aliases `@/*`), Vite renderer build, Vitest coverage (v8 ≥ 80%), and `electron-builder.yml` (`portable` + `dir` Windows targets) in `app/tsconfig.json`, `app/tsconfig.node.json`, `app/vite.config.ts`, `app/vitest.config.ts`, and `app/electron-builder.yml`
- [X] T003 Install npm dependencies in `app/` and verify `npm --prefix app run typecheck` succeeds cleanly

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core shared DTOs, domain error hierarchy, embedded `sql.js` portable database engine, forward SQL migrations, structured logger, and Electron Main/Preload security shell.

- [X] T004 [P] Define shared `snake_case` DTOs, `as const` unions (roles, statuses, calc modes, repair types), and base `AppError` hierarchy in `app/src/domain/types.ts` and `app/src/domain/errors.ts`
- [X] T005 [P] Author forward-only SQLite migrations `001_initial_schema.sql` (all 15 tables with `UNIQUE`, `CHECK`, `ON DELETE RESTRICT/CASCADE` per `data-model.md` for `pipelines.normalized_name`, `lines.name`, `pickets.name`, `pipes.label`, `measurements.measured_at`, `measurement_points.point_index`, `criticality_groups.turn_thickness_mm`, `wear_rate_overrides.rate_mm_per_year`, `wear_sector_profiles.factor`, `feature_wear_factors.factor`) and `002_seed_defaults.sql` (25 Regulation pipelines, K-1..K-3 thresholds, 4 criticality levels, global rate 4.5, 4 symmetric sectors, default local users & AD mappings, plus sample initial demo data for first launch) in `app/electron/migrations/001_initial_schema.sql` and `app/electron/migrations/002_seed_defaults.sql`
- [X] T006 Implement `sql.js` WASM database loader with `PRAGMA foreign_keys = ON`, atomic `.tmp` + rename portable file persistence (`PORTABLE_EXECUTABLE_DIR/data/pulpopipes.db`), and forward migration runner (`schema_migrations`) in `app/electron/dao/database.ts` and `app/electron/migrations/runner.ts`
- [X] T007 [P] Implement structured English logger and RBAC service guard (`admin` / `editor` / `viewer`) with immutable `audit_records` writer in `app/electron/main/logger.ts`, `app/electron/dao/accessDao.ts`, and `app/electron/services/rbacGuard.ts`
- [X] T008 Implement Electron Main process window lifecycle (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, CSP header), `window.slurryApi` preload bridge, and main-process esbuild build script in `app/electron/main/index.ts`, `app/electron/preload/index.ts`, and `app/scripts/build-electron.mjs`
- [X] T009 [P] Write integration tests verifying migrations, foreign keys, `CHECK` constraints, and 25-pipeline Regulation seed in `app/tests/integration/migrations.test.ts`

**Checkpoint**: Database engine, migrations, security preload bridge, and base app shell ready.

---

## Phase 3: User Story 3 — Детерминированный расчётный движок (`FR-7` + `CR-1…CR-6`) (Priority: P1) 🎯 Core

**Goal**: Isolated pure TypeScript calculation core producing deterministic per-point wear rates, 180° turn alignment, OLS historical regression, CR-4 adequacy deviations, remaining life, due dates, and recommendations.

**Independent Test**: `vitest` passes all reference scenarios (`A-7`, `A-8`, `A-9`, `A-18…A-23h`) and edge cases (`E-6…E-9`) within `±0.01 mm` / `±0.05 mm/year` with ≥ 80% coverage.

- [X] T010 [P] [US3] Implement sheet-name normalizer and shop-floor repair string parser (`06.23 М`, `02.15 Р`, `2022 Р`, `окт.20 М`, `Р/П`, free text) in `app/src/domain/normalization.ts`
- [X] T011 [US3] Implement pure deterministic calculation core (`CR-1` half-step angle $\theta_i$, `CR-2` sector multiplier, `CR-5` feature multipliers, `CR-6` OLS regression ≥ 3 consecutive years + 180° alignment `j = ((i - 1 + N/2) mod N) + 1`, `CR-4` forecast deviation check, `FR-7.4` recommendation priority, `FR-7.8` non-measurable periodic rule) in `app/src/domain/calcEngine.ts`
- [X] T012 [P] [US3] Write comprehensive unit tests covering `A-7`, `A-8`, `A-9`, `A-18…A-23h`, `E-6…E-9`, `CR-1…CR-6`, and normalizers in `app/tests/unit/calcEngine.test.ts` and `app/tests/unit/normalization.test.ts`

---

## Phase 4: User Story 2 — Загрузка цеховых Excel-файлов и контроль адекватности (`FR-6`, `FR-14`, `CR-3`, `CR-4`) (Priority: P1)

**Goal**: Fault-tolerant `.xlsx` ingestion supporting real shop-floor spreadsheets (variable 8–44 points, merged dates & «Нет доступа», special rows `Бандаж`/`УГОЛ`/`переезд`/`закопана`, service sheet skipping, CR-3 overwrite/protect reporting, CR-4 deviations, and upload journal).

**Independent Test**: Importing synthetic & real shop-floor `.xlsx` workbooks populates SQLite atomically per sheet, skips service/bad rows with exact line numbers, detects CR-4 deviations, and logs the report in `upload_logs`.

- [X] T013 [US2] Implement pure `exceljs` shop-floor parser (file size ≤ 100 MB check, dynamic `Т. 1…Т. N` header detection, merged cell expansion, decimal comma + `0.01 mm` rounding, special row parsing, row-level fault tolerance) in `app/src/domain/excelParser.ts`
- [X] T014 [P] [US2] Write unit tests and synthetic `.xlsx` fixture generator covering `E-1…E-5`, `E-10…E-16`, merged cells, 8–44 points, and special rows in `app/tests/unit/excelParser.test.ts`
- [X] T015 [US2] Implement measurement & upload DAO + recalculation service + Excel import service (persisting `measurements`, `measurement_points`, `repair_records`, `upload_logs`, respecting `measurements.protect_from_import` per `data-model.md`, detecting `CR-4` deviations, and triggering `pipe_statuses` recalculation) in `app/electron/dao/measurementDao.ts`, `app/electron/services/recalculationService.ts`, and `app/electron/services/excelImportService.ts`
- [X] T016 [P] [US2] Write integration test verifying end-to-end Excel import, CR-3 overwrite vs protect flag, and CR-4 deviation reporting in `app/tests/integration/excelImportService.test.ts`

---

## Phase 5: User Stories 1, 5 & 6 — Справочники, CRUD оборудования + Drag-and-Drop, Правка замеров CR-3 и Доступ (Priority: P1/P2)

**Goal**: Complete Main-process DAOs, services, and Zod-validated IPC handlers for Equipment 4-level CRUD + Drag-and-Drop transfers with undo + delete guard (`FR-006…FR-008`), Dictionaries with auto-recalc (`FR-009…FR-015`), Pipe Passport & CR-3 editing (`FR-032…FR-034`), Matrix overview (`FR-030`), and passwordless active profile/RBAC (`FR-001…FR-004`).

**Independent Test**: Integration tests verify Equipment CRUD, drag-and-drop moves with undo, delete-guard rejection on non-empty pickets, `turn >= replace` validation, CR-3 edit reason enforcement + original value preservation, and RBAC `FORBIDDEN_ROLE` enforcement for `viewer`.

- [X] T017 [P] [US6] Implement Equipment DAO and Dictionary DAO in `app/electron/dao/equipmentDao.ts` and `app/electron/dao/dictionaryDao.ts` (enforcing `data-model.md` constraints on `pipes.label`, `criticality_groups.turn_thickness_mm >= replace_thickness_mm`, `wear_rate_overrides.rate_mm_per_year >= 0`, `wear_sector_profiles.factor >= 0`, `feature_wear_factors.factor >= 0`)
- [X] T018 [US6] Implement EquipmentService (4-level create/update, pipe/picket/line drag-and-drop moves with undo snapshot preserving measurements & repairs, non-empty delete guard + explicit cascade delete) and DictionaryService (wear cascade, CR-1/2/4/5/6 settings, thresholds validation + bulk recalculation) in `app/electron/services/equipmentService.ts` and `app/electron/services/dictionaryService.ts`
- [X] T019 [P] [US5] Implement MeasurementService (full pipe passport with multi-year measurement history, CR-3 point edit requiring non-empty `measurement_points.edit_reason` per `data-model.md` and preserving `measurement_points.imported_thickness_mm`, manual measurement add/delete, `protect_from_import` toggle, audit record + instant recalculation) and AccessService (passwordless active user switch, local account create/toggle, AD group mapping) in `app/electron/services/measurementService.ts` and `app/electron/services/accessService.ts`
- [X] T020 [US1] Wire all Zod-validated Electron IPC handlers (`auth:*`, `matrix:*`, `pipe:*`, `equipment:*`, `import:*`, `dict:*` per `contracts/ipc-api.md`) into `app/electron/main/ipc/registerHandlers.ts` and connect in `app/electron/main/index.ts`
- [X] T021 [P] [US6] Write integration tests covering Equipment CRUD, drag-and-drop move + undo, delete-guard, CR-3 edits, thresholds validation, and RBAC guards in `app/tests/integration/equipmentAndMeasurement.test.ts`

---

## Phase 6: User Stories 1, 4, 5 & 6 — Frontend FSD v2.1 на `svs-react-ui@13.5.0` (Priority: P1/P2)

**Goal**: Implement the full React + strict TS FSD v2.1 UI matching the approved Target Prototype (`target-mvp-prototype.html`) connected live to `window.slurryApi` (SQLite persistence, zero mock-only state).

**Independent Test**: All 6 screens operate against live SQLite via IPC, survive app restart, pass `tsc --noEmit`, pass `review_ui_kit_usage` with 0 high/medium findings, and have zero console errors.

- [X] T022 [P] [US1] Create FSD `shared` layer (typed `window.slurryApi` client with dev fallback error handling, Russian `DD.MM.YYYY` date formatting, status helpers, and SVS-compliant app styles with zero `.svs-*` private selectors) in `app/src/renderer/shared/api/slurryClient.ts`, `app/src/renderer/shared/lib/format.ts`, and `app/src/renderer/shared/styles/app.css`
- [X] T023 [P] [US4] Create FSD `entities` layer (`PolarSectionSvg`, `KpiCardGrid`) and `features` layer (`EditPointModal`, `AddMeasurementModal`, `HierarchyObjectModal`) in `app/src/renderer/entities/pipe/PolarSectionSvg.tsx`, `app/src/renderer/entities/matrix/KpiCardGrid.tsx`, `app/src/renderer/features/edit-measurement/EditPointModal.tsx`, `app/src/renderer/features/edit-measurement/AddMeasurementModal.tsx`, and `app/src/renderer/features/manage-equipment/HierarchyObjectModal.tsx`
- [X] T024 [US4] Build Matrix Page (4-level expandable tree table, 5 clickable KPI cards, status tabs, search, sort, Add Object modal, and full Pipe Passport Drawer with historical date switcher, CR-3 point edit, manual measurement add/delete, and protect-from-import toggle) in `app/src/renderer/pages/matrix/MatrixPage.tsx`
- [X] T025 [P] [US2] Build Excel Upload Page (native OS `.xlsx` file picker via `import:pickExcelFile`, Steps indicator, overwrite/auto-create options, detailed CR-3/CR-4 report panel, and clickable upload journal modal) in `app/src/renderer/pages/excel-upload/ExcelUploadPage.tsx`
- [X] T026 [P] [US6] Build Equipment Directory Page (4-level tree with live HTML5 Drag-and-Drop pipe/picket/line transfer + Undo banner, 25 Regulation pipelines catalog, Add/Edit/Transfer modals, and non-empty delete guard modal) in `app/src/renderer/pages/equipment/EquipmentPage.tsx`
- [X] T027 [P] [US6] Build Wear & Profiles Page (5-level cascade table, interactive SVG sector profile, CR-1 shift toggle, CR-5 feature multipliers, CR-6 historical & CR-4 deviation settings with live save + recalculation) and Thresholds & Levels Page (K-1..K-3 live `turn >= replace` validation + criticality levels) in `app/src/renderer/pages/wear-profiles/WearProfilesPage.tsx` and `app/src/renderer/pages/thresholds/ThresholdsPage.tsx`
- [X] T028 [P] [US1] Build Roles & Access Page (active user/role switcher, AD/LDAP group mapping table, local accounts management) and App Shell (`ThemeProvider` Light/Dark toggle, branded collapsible `SideMenu` «Пульповоды / Контроль износа» with crisp icons & native tooltips, clean `NavigationBar` with Avatar hover `Tooltip`, mobile `Drawer`, and live RBAC context) in `app/src/renderer/pages/roles/RolesPage.tsx`, `app/src/renderer/app/App.tsx`, `app/src/renderer/main.tsx`, and `app/src/renderer/index.html`

---

## Phase 7: Polish, Quality Gates & Portable Windows Build

**Purpose**: Full test coverage verification, SVS UI Kit MCP compliance audit, production bundle build, and Windows Portable Electron `.exe` packaging + smoke test.

- [X] T029 Run `npm --prefix app run typecheck` and `npm --prefix app run test:coverage` verifying all unit & integration tests pass and domain coverage ≥ 80%
- [X] T030 Run SVS UI Kit MCP `review_ui_kit_usage` across `app/src/renderer/` verifying `status: "pass"`, `0` high/medium findings, `0` `.svs-*` private selectors, and `0` internal dist imports
- [X] T031 Run `npm --prefix app run build` and `npm --prefix app run dist:portable` to generate Windows Portable `.exe` (`app/release/SlurryPipeline-Portable.exe`) and unpacked portable folder (`app/release/win-unpacked/`), verify startup and `./data/pulpopipes.db` creation
- [X] T032 Update root `README.md` with Electron Portable MVP launch, build, and test instructions and mark all completed tasks in `specs/001-mvp-wear-control/tasks.md`

---

## Dependencies & Execution Order

- **Phase 1 (T001–T003)** → **Phase 2 (T004–T009)** → unlocks all feature work.
- **Phase 3 (T010–T012)** (Calculation Core) & **Phase 4 (T013–T016)** (Excel Parser + Import) build the core domain and can execute right after Phase 2.
- **Phase 5 (T017–T021)** wires all SQLite DAOs, services, RBAC, and Electron IPC handlers.
- **Phase 6 (T022–T028)** connects the FSD v2.1 `svs-react-ui` frontend to `window.slurryApi`.
- **Phase 7 (T029–T032)** validates tests ≥ 80%, SVS UI Kit MCP gate, and packages the final portable Windows `.exe`.
