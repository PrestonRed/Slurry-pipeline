# Research & Technical Decisions: Система контроля и прогнозирования износа пульповодов (Electron Portable MVP)

**Feature**: `001-mvp-wear-control`  
**Date**: 2026-12-10  
**Status**: Resolved (Zero open `NEEDS CLARIFICATION` items)

---

## 1. Desktop Runtime & Portable Packaging

- **Decision**: **Electron (v35+)** + **Vite** (`vite` for renderer, `esbuild`/`tsup` for Electron main & preload bundles) + **`electron-builder`** targeting Windows `portable` (single `.exe`) and `dir` (unpacked portable folder).
- **Rationale**:
  - Satisfies the primary delivery goal: a single portable Windows desktop application running in 1 click without installing Python, PostgreSQL, or Docker.
  - Preserves 100% of our React + TypeScript + `svs-react-ui@13.5.0` UI approved in `specs/001-mvp-wear-control/prototypes/target-mvp-prototype.html`.
  - Electron `PORTABLE_EXECUTABLE_DIR` (set automatically by `electron-builder` portable launcher) allows storing the SQLite database file right beside the `.exe` (`./data/pulpopipes.db`), so copying the folder/USB stick preserves all plant data.
- **Security Hardening**:
  - `BrowserWindow` runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.
  - Strict Content-Security-Policy (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:;`).
  - Only an allowlisted typed API (`window.slurryApi`) is bridged in `electron/preload/index.ts`; all IPC inputs are validated at runtime with **Zod**.
- **Alternatives Considered**:
  - *Electron + PyInstaller/Litestar sidecar*: rejected for MVP because it adds ~100 MB bundle bloat, 3–5s cold-start unpacking delay, antivirus false positives, and dual-toolchain build complexity.
  - *Tauri (Rust)*: rejected because the workspace lacks Rust toolchain and TypeScript end-to-end delivers faster iteration with shared DTO types between Main, Preload, and Renderer.

---

## 2. Embedded Portable Database (SQLite)

- **Decision**: **`sql.js`** (official SQLite 3 compiled to WebAssembly) wrapped behind a clean synchronous/transactional DAO repository layer in `electron/dao/` with **atomic file persistence** (`writeFileSync` to `.db.tmp` + `renameSync` to `pulpopipes.db`) on every committed write transaction and clean flush on app shutdown.
- **Rationale**:
  - Zero native C++ compilation (`node-gyp` / Visual Studio Build Tools not required) and zero Electron ABI mismatch issues on Windows with Node 26 / Electron 35+.
  - Full SQLite 3 relational engine: `PRAGMA foreign_keys = ON`, transactions, indexes, JSON functions, parameterized prepared statements (zero SQL injection risk).
  - Entire database (~5–25 MB for up to 25 pipelines / 12,500 pipes) executes in-memory in WASM → matrix aggregation queries execute in `< 10 ms` (far better than `SC-001` ≤ 3s budget), while atomic file swaps guarantee crash-safe portable persistence next to the `.exe`.
  - Unit & integration tests instantiate an isolated in-memory `sql.js` DB in `< 5 ms` with zero disk state.
- **Schema Evolution**:
  - Forward-only versioned SQL migrations in `electron/migrations/` (`001_initial_schema.sql`, `002_seed_defaults.sql`), tracked in `schema_migrations(version, applied_at)`. No runtime `create_all` or ad-hoc DDL.
- **Alternatives Considered**:
  - *`better-sqlite3`*: native C++ addon requiring `electron-rebuild` + Windows C++ SDK; fragile across Electron/Node upgrades and portable cross-builds.
  - *JSON flat file*: lacks relational integrity, transactions, foreign keys, and indexed querying on 12,500+ pipes and multi-year measurements.

---

## 3. Shop-Floor Excel Parser (`.xlsx`)

- **Decision**: **`exceljs`** (MIT, pure JavaScript/TypeScript, zero native dependencies) in an isolated domain module `src/domain/excelParser.ts`.
- **Rationale**:
  - Verified against the real shop-floor workbook (`замеры пульповодов рабочая_пример.xlsx`: 14 sheets including `'ПВ1'`, `'ПВ2'`, `'Лист1'`, `'ПВ2 Запад'`, `'ПВ 3'`, `'ПВ №4'`..`'ПВ № 12'`, `'ПВ 273 пр'`, `'накопит таблица'`).
  - `exceljs` exposes merged cell ranges (`worksheet.model.merges` and `cell.master`), formula cached results (`cell.result`), rich-text values (`cell.value.richText`), and Excel serial dates reliably.
  - Supports variable measurement point columns (`Т. 1`..`Т. N`, 8–44 points), automatic skipping of service/empty sheets lacking «Труба» and «Т. 1» headers, sheet name normalization (`ПВ №4` → `ПВ 4`, `ПВ1` → `ПВ 1`), merged date & «Нет доступа» expansion across full merged ranges, decimal comma parsing & rounding to `0.01 mm`, special rows (`Бандаж`, `УГОЛ`, `переезд`, `закопана`), repair history parsing (`06.23 М`, `02.15 Р`, `2022 Р`, `окт.20 М`, `Р/П`, free text), and row-level fault tolerance (skipping bad rows with row number, reason, raw text) with sheet-level atomicity.
- **File size guard**: Reject files > 100 MB or non-`.xlsx` extensions before loading into memory (`E-1`, `E-2`).
- **Alternatives Considered**:
  - *SheetJS (`xlsx`)*: community npm version (`0.18.5`) is unmaintained with known CVEs and awkward merged-cell typing; `exceljs` is actively typed and clean for `.xlsx`.

---

## 4. Deterministic Calculation Core (`FR-7 + CR-1…CR-6`)

- **Decision**: Pure TypeScript domain module `src/domain/calcEngine.ts` with zero framework/DB/Electron imports, verified against every reference acceptance scenario (`A-7`, `A-8`, `A-9`, `A-18…A-23h`) and edge case (`E-6…E-9`, `CR-1…CR-6`).
- **Key Formula Contracts**:
  1. **CR-1 Angular Layout**: $\theta_i = ((i - 1) \cdot \frac{360^\circ}{N} + \text{offset}) \bmod 360^\circ$, default $\text{offset} = 0.5 \cdot \frac{360^\circ}{N}$ (half-step clockwise from 12 o'clock).
  2. **CR-2 Sector Profile**: Intervals `[start_deg, end_deg)` covering `0°..360°` with coefficient $k_{\text{sector}} \ge 0$ (default `1.0` uniform).
  3. **CR-5 Feature Multipliers**: Extensible table of pipe attribute multipliers (`is_corner` default `1.0`, configurable e.g. `1.4`; `is_crossing` default `1.0`), multiplied together in normative mode: $V_i = V_{\text{cascade}} \cdot \prod K_{\text{feature}} \cdot k_{\text{sector}}(\theta_i)$.
  4. **CR-6 Historical OLS Mode + 180° Turn Normalization**:
     - If `is_measurable === false` → strictly fixed-period rule from last installation `М` (`FR-7.8`), ignoring historical mode.
     - Else if historical mode enabled AND ≥ `min_consecutive_years` (default `3`) consecutive calendar years of measurements exist after last `М` AND count of turns (`Р`/`Р/П`) after last `М` is `≤ 1`:
       - If 1 turn occurred: pre-turn measurements mapped to current orientation via $j = ((i - 1 + N/2) \bmod N) + 1$ (requires even & unchanged $N$; otherwise do not mix pre-turn series + emit warning).
       - Fit ordinary least squares (OLS) slope $b$ of thickness vs elapsed months ($\Delta\text{days} / 30.44$). Effective rate $V_i = \max(0, -b) \cdot 12$ mm/year. If $b \ge 0$ emit thickening warning; if $V_i > \text{anomaly\_threshold}$ (default `15` mm/year) emit high-wear warning. Do NOT reapply `CR-2`/`CR-5` factors!
       - If `> 1` turn after last `М`: emit data error warning and fall back to normative mode.
     - Else → normative cascade calculation.
  5. **Remaining Life & Recommendation Priority**:
     - Per measured point with $V_i > 0$: $R_i = \max(0, \lfloor (t_i(\text{today}) - T_{\text{replace}}) / (V_i / 12) \rfloor)$ months; zero-rate points ($V_i = 0$) do not constrain remaining life.
     - Priority: (1) non-measurable / all «Нет доступа» → `replace`; (2) already turned (`Р`/`Р/П`) after last `М` and $T_{\min} \le T_{\text{turn}}$ → `replace`; (3) $T_{\min} \le T_{\text{replace}}$ → `replace`; (4) $T_{\min} \le T_{\text{turn}}$ → `turn`; (5) else → `operate`.
  6. **CR-4 Adequacy Deviation Check**:
     - On new measurement, compare each point's actual value vs forecast from previous measurement: $\Delta_i = t_{\text{fact}} - t_{\text{forecast}}$. Flag if $|\Delta_i| > \text{dev\_mm}$ (default `1.5 mm`) or $|\Delta_i / t_{\text{forecast}}| \cdot 100\% > \text{dev\_pct}$ (default `30%`), recording direction («износ быстрее прогноза» / «толщина выше прогноза»).

---

## 5. Frontend Architecture & UI Contract

- **Decision**: React 18 + strict TypeScript (no TS `enum`, `as const` unions) + **FSD v2.1 (pages first)** + **`svs-react-ui@13.5.0`** (from local vendored tarball) directly implementing the user-approved Target Prototype (`specs/001-mvp-wear-control/prototypes/target-mvp-prototype.html`).
- **Approved Target UI Details**:
  - Collapsible branded `SideMenu` (`Пульповоды / Контроль износа`, crisp high-contrast icons, native instant `title` tooltips when collapsed, mobile `Drawer` on `≤ 1024px`).
  - Clean `NavigationBar` with theme toggle (`Светлая тема / Тёмная тема`) and user `Avatar` wrapped in `Tooltip` showing full name, login, and role (no top-bar role dropdown, no «Пилот» switch).
  - Clean business Russian labels throughout (zero `FR-*`/`CR-*`/`CRUD`/`МНК` spec codes in user-facing UI).
  - 6 full working screens: `Матрица состояния` (with styled 5 KPI cards + Drawer passport + CR-3 point/measurement edit + Add object modal), `Загрузка Excel` (Steps + Upload + detailed reports & journal), `Оборудование` (4-level CRUD + **HTML5 Drag-and-Drop** transfer with undo + 25 Regulation pipelines catalog + delete guard), `Износ и профили` (5-level cascade + interactive SVG sector profile + feature multipliers + historical/deviation settings), `Толщины и уровни` (K-1/K-2/K-3 thresholds with live `turn >= replace` validation + criticality levels), `Роли и доступ` (passwordless active profile switcher + local accounts + AD/LDAP group mapping).

---

## 6. Testing & Quality Strategy

- **Unit Tests (`vitest` + `@vitest/coverage-v8`)**: ≥ 80% coverage across `src/domain/` (`calcEngine`, `excelParser`, `validation`) covering all acceptance scenarios `A-7…A-23h` and edge cases `E-1…E-19`.
- **Integration Tests (`vitest`)**: In-memory `sql.js` database testing forward migrations, Equipment CRUD + drag-and-drop moves + delete guard, manual edits (`CR-3`), cascade wear recalculation, and real Excel fixture import (`замеры пульповодов рабочая_пример.xlsx` when present locally, plus synthetic deterministic `.xlsx` fixtures committed in `tests/fixtures/`).
- **UI & Build Verification**: `tsc --noEmit`, SVS UI Kit MCP `review_ui_kit_usage`, browser visual QA, and `electron-builder --win portable --dir` producing runnable portable `.exe` and unpacked directory.
