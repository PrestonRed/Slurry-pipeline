# Slurry Pipeline Wear Control System Constitution

## Core Principles

### I. Spec-Driven Development & Reference Data Fidelity (NON-NEGOTIABLE)

All application features MUST be derived from versioned Spec Kit specifications before implementation.
The baseline functional specification MUST unify preliminary specification `F-1.md` with all six
change requests `CR-1` through `CR-6` from `комментарии к спеке F1 от 151126.docx` (half-step
angular point layout, sector wear profiles, UI measurement editing, forecast adequacy checks,
corner-pipe wear multiplier, and OLS historical wear-rate mode with 180-degree turn alignment).

All business thresholds (including emergency, replacement, and turn thicknesses), wear rates,
sector profiles, feature multipliers, criticality categories, colors, and alert horizons MUST be
stored in configurable database dictionaries (`NFR-7`), never hardcoded as code constants. The Excel
ingestion module MUST conform to actual shop-floor `.xlsx` files (variable 8–44 measurement points,
merged cells, special rows `Бандаж`/`УГОЛ`, partial loads, row-level fault tolerance without failing
valid rows), MUST provide a downloadable standardized contractor Excel template, and MUST support
transactional rollback (deletion) of an uploaded batch together with its imported measurements.

### II. Deterministic Isolated Calculation Core

The wear forecasting, remaining-life, adequacy-deviation, and maintenance-recommendation engine
MUST live as an isolated, deterministic domain module inside `src/services/` with pure calculation
functions independent of HTTP frameworks, DI containers, and database drivers.

Calculations MUST support per-point wear rates (`V_i`), automatic switching between historical
OLS regression mode (`CR-6`, enabled by default for ≥3 consecutive calendar years after last
installation with 180-degree orientation normalization for a single turn) and normative cascade
mode (`V_cascade * K_feature * K_sector`), fixed-period scheduling for non-measurable pipes,
emergency-state detection (`t_now <= emergency_thickness_mm`), negative-dynamics anomaly flagging
(`last_point > prev_point`), and separate approaching-horizon tracking for replacement vs. turn.
All recalculations MUST be idempotent full recalculations of affected pipes triggered automatically
on measurement uploads, upload rollbacks, manual edits, repair history updates, dictionary/attribute
changes, and calendar-day rollover so projected thicknesses always reflect the current date.

### III. Strict Layered Application Architecture (Portable Electron MVP & Server Profile)

For the **MVP Portable Desktop Delivery Profile** (ratified in v1.1.0), the application MUST be built
as a self-contained **Electron + strict TypeScript** portable Windows application (`electron-builder`
`portable` target) requiring zero external runtimes (no Python, PostgreSQL, or Docker on the host PC):

- `electron/main/`: Main process composition root, window lifecycle, strict IPC handlers (thin
  transport adapters validating payloads with Zod; MUST NOT contain business logic or raw SQL).
- `electron/preload/`: Minimal `contextBridge` typed API exposing ONLY explicit allowlisted IPC
  channels (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`).
- `src/domain/` (or `electron/core/`): Pure deterministic calculation core (`FR-7 + CR-1…CR-6`) and
  Excel parser module (`FR-6`) with zero Electron, HTTP, or DB dependencies.
- `electron/services/`: Business logic, RBAC enforcement, transaction boundaries, recalculation
  orchestration, and audit logging.
- `electron/dao/`: SQLite repository layer (`better-sqlite3` or pure-WASM `sql.js` / Node SQLite)
  reading/writing a portable database file stored alongside the executable (`./data/pulpopipes.db`).
- `electron/migrations/`: Forward-only versioned SQL migrations tracked in `schema_migrations` table
  (no ad-hoc runtime DDL outside versioned migrations).

For future **Corporate Multi-User Server Deployment** (Stages V1/V2 server mode), the project retains
compatibility with Corporate Development Standard V2 (`Python + Litestar + Pydantic v2 + SQLAlchemy 2
+ Alembic + PostgreSQL 15+ + Docker Compose`), sharing the identical domain model, calculation formulas,
Excel parsing rules, and React/FSD frontend.

Additional non-negotiable architecture constraints:
- No source module longer than 600 lines; no hidden import-time side effects.
- Clean startup/shutdown lifecycle with DB flush/close on quit; test factories MUST allow in-memory
  SQLite DB injection in unit/integration tests.
- Heavy Excel parsing and bulk recalculations MUST NOT freeze the Electron UI (progress events or
  worker/async chunking).
- DB columns and IPC DTO fields MUST use English `snake_case` consistently across layers.

### IV. Frontend Architecture & SVS UI Kit Discipline

The frontend MUST be built with **React + strict TypeScript** (`.js` files for new application code
are forbidden; TypeScript `enum` is forbidden — use `as const` objects with derived union types).
Architecture follows **FSD v2.1 (pages first)**: layers `app` → `pages` → `widgets` → `features` →
`entities` → `shared`, no empty pre-created layers/segments, explicit re-exports in `index.ts`
(`export *` forbidden), absolute cross-slice imports (`@/...`), relative intra-slice imports,
`@x` cross-imports allowed strictly within `entities`, and zero circular module dependencies.

UI components MUST use **`svs-react-ui` (`13.5.0`)** via its public package exports and follow the
SVS UI Kit MCP workflow (`get_context_for_task` → `get_reading_route` → `get_visual_qa_checklist` →
`review_ui_kit_usage`; local CLI fallback if MCP transport is unavailable). Deep imports from
`svs-react-ui/dist/src`, undocumented `.svs-*` private selectors, and coupling to internal DOM
structure are forbidden.

React and UI quality constraints:
- Prefer composition, compound components, and `{ state, actions, meta }` context DI over boolean
  prop proliferation; never declare components inside components.
- Use stable entity IDs as `key` (never array indices), cancel `fetch` via `AbortController`,
  compute derived state during render (not `useState` + `useEffect`), use immutable `.toSorted()`,
  and render modals/popovers via portals with focus trap and `Escape` handling.
- Enforce accessibility (semantic HTML, keyboard navigation, no positive `tabIndex`, color never
  sole status indicator) and true responsiveness (no `transform: scale` mobile hacks, no blocking
  user zoom, local horizontal scroll for wide tables).

### V. Security, Authentication & Zero-Secret Hygiene (NON-NEGOTIABLE)

Secrets, tokens, passwords, internal service URLs, usernames, and PII MUST NEVER appear in Git,
source code, README, tests, logs, API responses, URLs, or frontend bundles. `.env` MUST stay
gitignored; `.env.example` with documented placeholders is mandatory.

Authentication and RBAC (`view`, `editor`, `admin`) MUST be enforced cleanly in the service layer:
- In the **Portable Electron MVP** profile, the app launches directly into the workspace without a
  blocking password gate (defaulting to the active local profile persisted in SQLite), while full
  role/user switching (`Администратор`, `Редактор`, `Просмотр`), local accounts management, and
  AD/LDAP group mapping configuration live in the «Роли и доступ» module.
- In the **Server Profile** (when deployed on-premise), JWT + pluggable AD/LDAP authentication guards
  every HTTP endpoint.
All external inputs (IPC payloads, Excel files ≤ 100 MB, URLs, persisted state) MUST be validated at
runtime (Zod). SQL string concatenation is forbidden (parameterized queries only); XSS-safe JSX
rendering is mandatory (no unsanitized `dangerouslySetInnerHTML`, no `javascript:`/`data:` URLs);
Electron renderer MUST keep `contextIsolation: true` and `nodeIntegration: false`.

### VI. Observability, Error Handling & Test-First Quality Gates

Backend logging MUST use **loguru** exclusively with English log messages (`print` is forbidden).
Bare `except:` is forbidden; `except Exception` is allowed only at the application boundary;
re-raises MUST use `raise ... from err`. Domain errors MUST inherit from a project base `*Error`
class (`Exception`), be logged once at origin with non-sensitive context, and map centrally to the
unified JSON error contract (`{"error": {"code", "message", "details"}}`) without leaking stack
traces, SQL, or secrets in HTTP 500 responses.

User-facing UI text, reports, Excel exports, docstrings (reST), comments, and `README.md` MUST be
in Russian (UI date format `DD.MM.YYYY`); code identifiers, DB columns, and logs MUST be in English.

Testing gates:
- Core domain (calculation engine `FR-7 + CR-1…CR-6` and Excel parser `FR-6`) unit test coverage MUST
  be ≥ 80% (`vitest --coverage`); unit tests MUST be isolated from filesystem/UI and cover all
  reference scenarios `A-7…A-23h` and edge cases `E-1…E-25`.
- Integration tests MUST verify SQLite migrations, IPC service operations, manual edits (`CR-3`),
  drag-and-drop transfers (`FR-008`), and real Excel fixture ingestion (`замеры пульповодов`).
- Every production bug fix MUST include a regression test.

### VII. Phased Delivery & Reproducible Containerization

Delivery follows the five incremental stages from `F-1.md` (with `CR-1…CR-6` integrated):
1. **Stage 0 (Skeleton)**: Repo, Docker Compose (`api`, `db`, `frontend`), Alembic migrations,
   local/AD auth & RBAC, `/health` + `/ready`, SPA shell on `svs-react-ui`, lint/type/test CI.
2. **Stage 1 (MVP)**: Dictionaries (`FR-2…FR-5` + `CR-1/CR-2/CR-5/CR-6` config, emergency
   thresholds, per-pipeline wear cascade UI, configurable degree/point sector profiles), Excel
   parser (`FR-6`) with contractor template download and batch upload rollback, full calculation
   core (`FR-7` + `CR-1/CR-2/CR-4/CR-5/CR-6` + negative dynamics + date-fresh projection), state
   matrix (`FR-8.1–8.4` with customer 5-card KPI dashboard including current-year measurement
   coverage and 24-month grouped forecast chart), pipe passport with current-date forecast profile
   and inline attributes + measurement table + UI editing (`CR-3`), historical data migration
   (`FR-14`).
3. **Stage 2 (V1)**: Extended pipe passport (4 polar ECharts diagrams with time-slider, comments),
   advanced filters (`FR-8.6`), Excel export (`FR-10`), full admin audit log UI (`FR-13`), web
   server deployment after desktop feedback sign-off, and coordinate-based pipeline geo-map
   visualization (concluding phase, aligned with corporate SARKS concept).
4. **Stage 3 (V2a)**: Subscriptions, scheduled email reports, event notifications (`FR-11`).
5. **Stage 4 (V2b)**: Self-hosted LLM AI chat with RAG and read-only tools (`FR-12`).

Development in this workspace uses public PyPI/npm registries, official base Docker images, and the
vendored `svs-react-ui-13.5.0.tgz` tarball while preserving full corporate compatibility: pinned
`uv.lock` (`uv lock --check`) and frontend lockfile, non-root Docker containers, `--no-dev` prod
builds, strict `.dockerignore`, and zero external network calls at runtime beyond configured
AD/LDAP, SMTP, and local LLM services.

## Technology Stack & Standards Matrix

| Layer | Standard Choice (MVP Portable Electron) | Mandatory Tooling / Constraints |
|---|---|---|
| Desktop Runtime & Packaging | **Electron 34+**, `electron-builder` (`portable` Windows `.exe` + unpacked portable folder) | `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, zero external runtime deps, portable `./data/` folder next to executable |
| Main Process & Data Engine | **TypeScript (strict)**, **Zod** (IPC validation), **ExcelJS / xlsx** (shop-floor `.xlsx` parser), isolated pure TS Calculation Core (`FR-7 + CR-1…CR-6`) | No TS `enum`, modules ≤ 600 lines, parameterized SQL only, `vitest` + coverage ≥ 80% on core & parser |
| Embedded Database | **SQLite** (portable local DB file `./data/pulpopipes.db` with WAL mode & foreign keys ON) | Forward-only versioned SQL migrations (`schema_migrations`), JSON columns for raw attributes/reports, materialized `pipe_status` cache |
| Frontend (Renderer) | **React 18+**, **TypeScript (strict)**, **Vite**, **`svs-react-ui@13.5.0`** (vendored `.tgz`), SVG/ECharts | FSD v2.1 (pages first), SVS UI Kit MCP (`review_ui_kit_usage` + `get_visual_qa_checklist`), strict `tsc --noEmit`, no TS `enum` |
| Future Server Profile (V1/V2 optional) | Python 3.12+, Litestar, SQLAlchemy 2, Alembic, PostgreSQL 15+, Docker Compose | Shares domain specification, DB schema semantics, and React FSD UI |

## Development Workflow & Quality Gates

1. **SDD Pipeline**: Execute features strictly through Spec Kit stages:
   `/speckit-specify` → `/speckit-clarify` (if ambiguities remain) → `/speckit-plan` →
   `/speckit-tasks` → `/speckit-analyze` → `/speckit-implement`.
2. **Pre-Merge Local Gates**: Before every commit/MR, run `uv lock --check`, `ruff format --check`,
   `ruff check`, `mypy --strict`, `pytest --cov` (≥ 80%), frontend typecheck/lint/build, and
   `review_ui_kit_usage` + browser visual QA for UI screens.
3. **Git Branching & Merge Governance (NON-NEGOTIABLE)**:
   - **No direct work on `master`**: Every new feature, change request, bug fix, or documentation
     update MUST be developed in its own dedicated branch created from `master` (naming:
     `NNN-feature-name` for SDD features, or `feat/<slug>`, `fix/<slug>`, `docs/<slug>`). Direct
     commits to `master` are strictly forbidden.
   - **Explicit approval required before merging into `master`**: Merging any branch into `master`
     (and pushing `master` to `origin`) is strictly prohibited until the user has reviewed the
     results and explicitly given permission to merge.
   - **Review & release hygiene**: Feature branches may be pushed to `origin/<branch>` for review
     or backup without touching `master`. Release branches `release-X.Y.Z` and immutable tags
     `X.Y.Z` are cut only from approved `master` commits; history of `master` MUST NEVER be
     rewritten.
4. **AI-Assisted Code Policy**: All AI-generated code MUST be verified against this constitution,
   linters, tests, and human review. Private business documents MUST NOT be leaked to unauthorized
   external services.

## Governance

This Constitution supersedes ad-hoc engineering practices and reconciles `F-1.md`, `CR-1…CR-6`,
and Corporate Development Standards V2. Every specification, implementation plan, and code review
MUST verify compliance with these principles.

- **Deviations**: Any deviation from a mandatory rule requires explicit written approval from the
  project/tech lead, documented in the PR/MR (rule, reason, scope, remediation deadline, approver)
  and inline (`# noqa` / `# type: ignore[code]` with reason) where applicable. Weakening Ruff,
  mypy, or coverage thresholds without approval is forbidden.
- **Amendments**: Changes to this constitution follow Semantic Versioning (`MAJOR` for breaking
  governance/principle changes, `MINOR` for new principles or material expansions, `PATCH` for
  clarifications) and MUST update `Last Amended` and include a Sync Impact Report during review.

**Version**: 1.3.0 | **Ratified**: 2026-12-10 | **Last Amended**: 2026-12-26 (Added NON-NEGOTIABLE Git Branching & Merge Governance: all new development MUST happen in dedicated branches; merging into `master` requires explicit user approval)
