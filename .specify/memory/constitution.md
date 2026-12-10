# Slurry Pipeline Wear Control System Constitution

## Core Principles

### I. Spec-Driven Development & Reference Data Fidelity (NON-NEGOTIABLE)

All application features MUST be derived from versioned Spec Kit specifications before implementation.
The baseline functional specification MUST unify preliminary specification `F-1.md` with all six
change requests `CR-1` through `CR-6` from `комментарии к спеке F1 от 151126.docx` (half-step
angular point layout, sector wear profiles, UI measurement editing, forecast adequacy checks,
corner-pipe wear multiplier, and OLS historical wear-rate mode with 180-degree turn alignment).

All business thresholds, wear rates, sector profiles, feature multipliers, criticality categories,
colors, and alert horizons MUST be stored in configurable database dictionaries (`NFR-7`), never
hardcoded as code constants. The Excel ingestion module MUST conform to actual shop-floor `.xlsx`
files (variable 8–44 measurement points, merged cells, special rows `Бандаж`/`УГОЛ`, partial loads,
and row-level fault tolerance without failing valid rows).

### II. Deterministic Isolated Calculation Core

The wear forecasting, remaining-life, adequacy-deviation, and maintenance-recommendation engine
MUST live as an isolated, deterministic domain module inside `src/services/` with pure calculation
functions independent of HTTP frameworks, DI containers, and database drivers.

Calculations MUST support per-point wear rates (`V_i`), automatic switching between historical
OLS regression mode (`CR-6`, enabled by default for ≥3 consecutive calendar years after last
installation with 180-degree orientation normalization for a single turn) and normative cascade
mode (`V_cascade * K_feature * K_sector`), and fixed-period scheduling for non-measurable pipes.
All recalculations MUST be idempotent full recalculations of affected pipes triggered automatically
on measurement uploads, manual edits, repair history updates, and dictionary/attribute changes.

### III. Strict Backend Layered Architecture (Python / Litestar)

Backend services MUST follow Corporate Development Standard V2 (`02. Требования к коду`) using
Python + **Litestar**, **Pydantic v2**, **SQLAlchemy 2 (async)**, **Alembic**, **dishka** (DI),
**uvicorn**, **loguru**, and **uv** (`pyproject.toml` + `uv.lock`):

- `src/api/`: HTTP adaptation, versioned routes (`v1`), Pydantic DTOs; MUST NOT contain business
  logic or direct DAO/storage calls (sole exception: `/ready` dependency checks).
- `src/services/`: Business logic, RBAC enforcement, calculations, state transitions, and transaction
  boundaries; MUST NOT depend on Litestar or `dishka` (dependencies injected via constructor).
- `src/dao/`: Database queries, repositories, and external transport clients; MUST NOT build HTTP
  responses.
- `src/config/`: Typed Pydantic configuration validated fail-fast at startup.
- `src/internal/`: DI providers (`dishka`), resource lifecycle management, and scheduled jobs.
- `src/shared/`: Strictly cross-layer primitives; no dumping-ground `utils.py`, no transport or DI
  dependencies.
- `main.py`: Explicit composition root (config, logging, DI, HTTP app, lifespan).

Additional non-negotiable backend constraints:
- No source module longer than 600 lines; no hidden import-time initialization (config loading,
  connections, or background tasks on module import).
- Explicit lifespan ownership with clean shutdown and partial-startup rollback; app factory MUST
  allow dependency overrides in tests.
- No blocking I/O or heavy CPU work inside the async event loop; explicit timeouts on every
  external call (DB, AD/LDAP, SMTP, LLM).
- Mandatory `/health` (liveness) and `/ready` (readiness of DB and required dependencies) endpoints.
- Database schema changes ONLY via forward Alembic migrations (`create_all` and runtime DDL in
  application code are forbidden). DB columns and DTO fields MUST use English `snake_case` without
  renaming across layers.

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

Authentication uses JWT (short-lived access + refresh tokens) with RBAC (`view`, `editor`, `admin`),
implemented with a local dev/break-glass provider and a pluggable **AD/LDAP** adapter per `F-1.md`.
Server-side authorization MUST guard every protected endpoint and operation; frontend role checks
are UX-only. All external inputs (HTTP payloads, Excel files ≤ 100 MB, URLs, `localStorage`) MUST
be validated at runtime. TLS certificate verification MUST NOT be disabled (`verify=False`
forbidden); SQL string concatenation is forbidden; XSS-safe JSX rendering is mandatory (no
unsanitized `dangerouslySetInnerHTML`, no `javascript:`/`data:` URLs). Frontend MUST distinguish
`401`, `403`, and network errors cleanly and wipe only app-scoped state on logout.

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
- Backend unit test coverage MUST be ≥ 80% (`pytest-cov`); unit tests MUST be isolated from network
  and database and mirror `src/` under `tests/unit/`.
- Integration and contract tests MUST cover all error/edge cases `E-1…E-25` and acceptance criteria
  `A-1…A-23h` using representative Excel fixtures.
- Every production bug fix MUST include a regression test.

### VII. Phased Delivery & Reproducible Containerization

Delivery follows the five incremental stages from `F-1.md` (with `CR-1…CR-6` integrated):
1. **Stage 0 (Skeleton)**: Repo, Docker Compose (`api`, `db`, `frontend`), Alembic migrations,
   local/AD auth & RBAC, `/health` + `/ready`, SPA shell on `svs-react-ui`, lint/type/test CI.
2. **Stage 1 (MVP)**: Dictionaries (`FR-2…FR-5` + `CR-1/CR-2/CR-5/CR-6` config), Excel parser
   (`FR-6`), full calculation core (`FR-7` + `CR-1/CR-2/CR-4/CR-5/CR-6`), state matrix
   (`FR-8.1–8.3`), basic pipe card + measurement table + UI editing (`CR-3`), historical data
   migration (`FR-14`), pilot filter (PV 1, Line 1, PK 0–6).
3. **Stage 2 (V1)**: Full pipe passport (4 polar ECharts diagrams with CR-1 layout, comments),
   KPI dashboard & 24-month chart (`FR-8.4`), filters/search (`FR-8.6`), Excel export (`FR-10`),
   audit log (`FR-13`).
4. **Stage 3 (V2a)**: Subscriptions, scheduled email reports, event notifications (`FR-11`).
5. **Stage 4 (V2b)**: Self-hosted LLM AI chat with RAG and read-only tools (`FR-12`).

Development in this workspace uses public PyPI/npm registries, official base Docker images, and the
vendored `svs-react-ui-13.5.0.tgz` tarball while preserving full corporate compatibility: pinned
`uv.lock` (`uv lock --check`) and frontend lockfile, non-root Docker containers, `--no-dev` prod
builds, strict `.dockerignore`, and zero external network calls at runtime beyond configured
AD/LDAP, SMTP, and local LLM services.

## Technology Stack & Standards Matrix

| Layer | Standard Choice | Mandatory Tooling / Constraints |
|---|---|---|
| Backend | Python 3.12+ (or matching `.python-version`), Litestar, Pydantic v2, dishka, SQLAlchemy 2 (async), asyncpg/psycopg, Alembic, uvicorn, loguru, openpyxl, ldap3, PyJWT, APScheduler | `uv` + `uv.lock`, `ruff format --check`, `ruff check` (line length ≤ 120), `mypy --strict`, `pytest` + `pytest-cov` (≥ 80%), `gitleaks`, `pip-audit` |
| Frontend | React 18+, TypeScript (strict), Vite, `svs-react-ui@13.5.0` (vendored `.tgz`), ECharts (polar & bar charts) | FSD v2.1 (pages first), SVS UI Kit MCP (`review_ui_kit_usage` + `get_visual_qa_checklist`), ESLint/TypeScript strict checks, no TS `enum` |
| Database | PostgreSQL 15+ | Alembic-only migrations, JSONB for raw attributes/reports, materialized `pipe_status` & per-point rate cache |
| Containers | Docker Compose (`api`, `frontend`/nginx, `db`, `scheduler`, optional `llm`) | Non-root user, `--no-dev`, `.dockerignore` excluding `.venv`/`.env`/`.git`, reproducible lockfiles |

## Development Workflow & Quality Gates

1. **SDD Pipeline**: Execute features strictly through Spec Kit stages:
   `/speckit-specify` → `/speckit-clarify` (if ambiguities remain) → `/speckit-plan` →
   `/speckit-tasks` → `/speckit-analyze` → `/speckit-implement`.
2. **Pre-Merge Local Gates**: Before every commit/MR, run `uv lock --check`, `ruff format --check`,
   `ruff check`, `mypy --strict`, `pytest --cov` (≥ 80%), frontend typecheck/lint/build, and
   `review_ui_kit_usage` + browser visual QA for UI screens.
3. **Git & Release Hygiene**: Primary branches `master` and `dev`; release branches `release-X.Y.Z`;
   immutable production tags `X.Y.Z` (without `v` prefix); hotfixes merged back into `dev`;
   rollbacks performed via previous release artifact without rewriting `master` history.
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

**Version**: 1.0.0 | **Ratified**: 2026-12-10 | **Last Amended**: 2026-12-10
