# Implementation Plan: Система контроля и прогнозирования износа пульповодов (Electron Portable MVP)

**Branch**: `001-mvp-wear-control` | **Date**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-mvp-wear-control/spec.md` + approved Target UI Prototype `specs/001-mvp-wear-control/prototypes/target-mvp-prototype.html` + Constitution `v1.1.0`.

---

## Summary

Реализовать автономное **портативное настольное приложение на базе Electron** (Windows portable `.exe` + распакованная портативная сборка) для контроля технического состояния пульповодов, прогнозирования износа стенок труб и планирования работ ТОиР (Этап 0 + Этап 1 MVP с полным учётом всех шести замечаний `CR-1…CR-6`).

Приложение объединяет:
- **Интерфейс (Renderer)** на React 18 + strict TypeScript + FSD v2.1 + корпоративный UI Kit **`svs-react-ui@13.5.0`** в точном соответствии с утверждённым целевым прототипом (6 рабочих разделов, сворачиваемая левая панель с эмблемой, светлая/тёмная тема, профиль пользователя по наведению на аватар, drag-and-drop в справочнике оборудования, отсутствие технического жаргона в UI);
- **Изолированное детерминированное расчётное ядро и парсер Excel** на чистом TypeScript (`exceljs` + полный набор формул `FR-7` и `CR-1…CR-6`);
- **Встроенную локальную БД SQLite** (`sql.js` WASM с версионированными SQL-миграциями и атомарным сохранением файла `./data/pulpopipes.db` рядом с портативным `.exe`), запускаемую мгновенно в один клик без установки Python, PostgreSQL или Docker и без блокирующего экрана пароля.

---

## Technical Context

**Language/Version**: TypeScript 5.7+ (strict mode, no `enum`), Node.js 20+ (dev host `v26.5.1`)  
**Primary Dependencies**: Electron 35+, React 18.3, Vite 6, `svs-react-ui@13.5.0` (vendored `.tgz`), `sql.js` (WASM SQLite 3), `exceljs` (`.xlsx` parser), `zod` (runtime IPC validation), `electron-builder` (`portable` + `dir` Windows targets)  
**Storage**: Portable local SQLite database file `./data/pulpopipes.db` located next to `PORTABLE_EXECUTABLE_DIR` / app executable, initialized via forward-only SQL migrations (`schema_migrations`)  
**Testing**: Vitest + `@vitest/coverage-v8` (≥ 80% coverage on domain calc core & Excel parser; in-memory SQLite integration tests for IPC services & migrations) + SVS UI Kit MCP `review_ui_kit_usage` + browser/Electron smoke verification  
**Target Platform**: Windows 10/11 (x64) portable desktop executable (zero installation, zero external runtime dependencies, offline-capable)  
**Project Type**: Desktop app (Electron Main + Preload + React FSD Renderer + shared pure TS domain core)  
**Performance Goals**: Matrix render on 25 pipelines / 12,500 pipes ≤ 3s (`SC-001`); pipe passport open ≤ 1s; Excel import of 24 sheets / ~9,900 rows ≤ 60s (`SC-002`); manual point edit recalculation ≤ 2s (`SC-005`)  
**Constraints**: Offline-first portable single-folder/single-`.exe` delivery; strict `contextIsolation: true` / `nodeIntegration: false` / `sandbox: true`; no secrets or internal paths in repo; files ≤ 600 lines; public `svs-react-ui` exports only (zero `.svs-*` private selectors); Russian business UI with `DD.MM.YYYY` dates  
**Scale/Scope**: Up to 25 pipelines, 12,500 pipes, 4+ years of historical measurements (8–44 points/pipe), 6 full interactive application screens + passport Drawer + modals

---

## Constitution Check

*Checked against `.specify/memory/constitution.md` v1.1.0 (pre-Phase 0 and re-checked post-Phase 1 design).*

| Principle | Status | Verification / Notes |
|---|---|---|
| **I. SDD & Reference Data Fidelity** | **PASS** | Unifies `F-1.md` + `CR-1…CR-6` + Regulation УПКиО (25 pipelines, «пульповод» terminology). All thresholds/rates/profiles stored in SQLite dictionaries (`NFR-7`). |
| **II. Deterministic Isolated Calculation Core** | **PASS** | Pure TS module `app/src/domain/calcEngine.ts` with zero Electron/DB/UI imports; supports CR-1/2/4/5/6, 180° turn alignment, idempotent recalculation. |
| **III. Strict Layered Architecture (Electron Portable)** | **PASS** | Clean separation: `electron/main` (thin Zod-validated IPC) → `electron/services` (RBAC, transactions, recalc orchestration) → `electron/dao` (parameterized SQLite) → `electron/migrations` (forward-only SQL). Preload uses `contextBridge` with `sandbox: true`. |
| **IV. Frontend Architecture & SVS UI Kit** | **PASS** | React 18 + strict TS (no `enum`) + FSD v2.1 (pages first) + `svs-react-ui@13.5.0` public exports only + SVS UI Kit MCP gate (`review_ui_kit_usage`). |
| **V. Security & Zero-Secret Hygiene** | **PASS** | `contextIsolation: true`, `nodeIntegration: false`, Zod validation, parameterized SQL, no secrets/internal paths in Git, service-layer RBAC enforced on every write IPC channel. |
| **VI. Observability, Errors & Quality Gates** | **PASS** | Structured English logging in Main process, unified Russian `AppErrorDto` contract, Vitest coverage ≥ 80% covering `A-7…A-23h` and `E-1…E-25`. |
| **VII. Phased Delivery & Portable Packaging** | **PASS** | Delivers Stage 0 + Stage 1 MVP as portable Windows Electron app (`electron-builder` `portable` + `dir`), keeping domain & schema aligned for future V1/V2 or server deployment. |

**Gate Result**: **PASS** (Zero violations; Complexity Tracking table empty).

---

## Project Structure

### Documentation (this feature)

```text
specs/001-mvp-wear-control/
├── spec.md              # Feature specification (Этап 0 + Этап 1 MVP + CR-1…CR-6)
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical decisions (Electron, sql.js, exceljs, calc core)
├── data-model.md        # Phase 1 SQLite relational schema & forward migrations
├── quickstart.md        # Phase 1 dev, test & portable .exe validation guide
├── contracts/
│   └── ipc-api.md       # Phase 1 Electron IPC & window.slurryApi contracts
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── prototypes/
    └── target-mvp-prototype.html  # Approved interactive SVS UI Kit reference
```

### Source Code (repository root)

```text
app/                                    # Electron Portable MVP application workspace
├── package.json                        # Scripts: dev, build, typecheck, test, dist:portable
├── tsconfig.json                       # Strict TS base config
├── tsconfig.node.json                  # Main/preload/domain TS config
├── vite.config.ts                      # Renderer Vite config + FSD `@/` alias
├── vitest.config.ts                    # Unit & integration test config + v8 coverage
├── electron-builder.yml                # Portable Windows (.exe + dir) packaging config
├── electron/
│   ├── main/
│   │   ├── index.ts                    # App lifecycle, BrowserWindow, portable DB path
│   │   ├── ipc/                        # Thin Zod-validated IPC route modules (auth, matrix, pipe, equipment, import, dict)
│   │   └── logger.ts                   # Structured English logger
│   ├── preload/
│   │   └── index.ts                    # Strict contextBridge exposing window.slurryApi
│   ├── migrations/
│   │   ├── runner.ts                   # Forward-only schema_migrations runner
│   │   ├── 001_initial_schema.sql      # Complete normalized SQLite schema
│   │   └── 002_seed_defaults.sql       # 25 Regulation pipelines, K-1..K-3, levels, wear defaults, local profiles
│   ├── dao/
│   │   ├── database.ts                 # sql.js WASM loader + atomic portable file persistence
│   │   ├── equipmentDao.ts             # 4-level hierarchy queries, transfer, delete-guard
│   │   ├── measurementDao.ts           # Measurements, points, manual edits, repairs
│   │   ├── dictionaryDao.ts            # Wear overrides, sectors, features, thresholds, levels
│   │   └── accessDao.ts                # Users, AD group mappings, upload logs, audit records
│   └── services/
│       ├── rbacGuard.ts                # Service-layer role enforcement & audit helper
│       ├── recalculationService.ts     # Loads inputs -> invokes pure calcEngine -> persists pipe_statuses
│       ├── equipmentService.ts         # CRUD, drag-and-drop moves + undo stack, cascade delete guard
│       ├── measurementService.ts       # Passport read, CR-3 point/measurement edit/add/delete
│       ├── excelImportService.ts       # File validation, excelParser orchestration, sheet-atomic save, report
│       ├── dictionaryService.ts        # Validation (turn >= replace) + auto bulk recalculation
│       └── accessService.ts            # Active profile switching, local accounts, AD mappings
├── src/                                # Shared pure domain + React FSD v2.1 Renderer
│   ├── domain/                         # ZERO Electron/DB/React imports (reusable in Main & tests)
│   │   ├── types.ts                    # Shared snake_case DTOs & `as const` unions
│   │   ├── errors.ts                   # Base AppError hierarchy
│   │   ├── calcEngine.ts               # Deterministic FR-7 + CR-1/2/4/5/6 engine
│   │   ├── excelParser.ts              # Shop-floor .xlsx parser (exceljs, 8-44 pts, merges, special rows)
│   │   └── normalization.ts            # Sheet name & repair text normalizers
│   └── renderer/                       # FSD v2.1 (pages first) on svs-react-ui@13.5.0
│       ├── index.html
│       ├── app/                        # Entrypoint, ThemeProvider (Light/Dark), AppShell (SideMenu + NavigationBar)
│       ├── pages/
│       │   ├── matrix/                 # Матрица состояния + KPI cards + Pipe Passport Drawer
│       │   ├── excel-upload/           # Загрузка Excel + Steps + Upload report modal + journal
│       │   ├── equipment/              # Справочник оборудования + HTML5 Drag-and-Drop + 25 ПВ catalog
│       │   ├── wear-profiles/          # Износ и профили (каскад, SVG секторов, признаки, история)
│       │   ├── thresholds/             # Толщины К-1..К-3 и уровни критичности
│       │   └── roles/                  # Роли и доступ (переключение профиля, локальные, AD/LDAP)
│       ├── features/                   # Reusable interactive flows (edit-point, add-measurement, hierarchy-modal)
│       ├── entities/                   # Domain UI components (PolarSectionSvg, StatusBadge, KpiCard)
│       └── shared/                     # Typed window.slurryApi wrapper, formatting (DD.MM.YYYY), CSS tokens
└── tests/
    ├── unit/
    │   ├── calcEngine.test.ts          # All reference scenarios A-7..A-23h & edge cases E-6..E-9
    │   ├── excelParser.test.ts         # Merged cells, 8-44 pts, service sheets, defects E-1..E-16
    │   └── normalization.test.ts       # Sheet names & shop-floor repair parser tests
    ├── integration/
    │   ├── migrations.test.ts          # Forward migrations & 25-pipeline seed verification
    │   ├── equipmentService.test.ts    # CRUD, drag-and-drop moves + undo, delete-guard FR-008
    │   ├── measurementService.test.ts  # CR-3 edit/add/delete, audit trail, instant recalc
    │   └── excelImportService.test.ts  # End-to-end .xlsx import, CR-3 overwrite/protect, CR-4 deviations
    └── fixtures/                       # Deterministic synthetic .xlsx fixtures for automated tests
```

**Structure Decision**: Выбран единый TypeScript-воркспейс `app/` в корне репозитория с жёстким разделением слоёв (`src/domain` — чистая доменная логика, `electron/` — Main/Preload/DAO/Migrations/Services, `src/renderer/` — React FSD v2.1 на `svs-react-ui@13.5.0`), что позволяет разделять строгие типы DTO между всеми слоями, тестировать ядро в Vitest без запуска Electron и собирать единый портативный `.exe` через `electron-builder`.

---

## Complexity Tracking

Нарушений Конституции нет — раздел оставлен пустым.
