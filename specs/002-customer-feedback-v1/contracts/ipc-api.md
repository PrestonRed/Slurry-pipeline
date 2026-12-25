# IPC API Contract Delta: `002-customer-feedback-v1` (`window.slurryApi`)

**Feature**: `002-customer-feedback-v1`  
**Transport**: Electron `ipcMain.handle` / `ipcRenderer.invoke` via `contextBridge.exposeInMainWorld('slurryApi', ...)`  
**Validation**: Every request payload validated in Main process via **Zod**; responses use `snake_case` DTOs and unified `AppErrorDto`.

---

## 1. Updated Matrix & Pipe Passport Channels (`matrix:*`, `pipe:*`)

### `matrix:getOverview` (Updated — `FR-038`, `FR-039`, `FR-041`, `FR-042`, `FR-043`)
- **Role**: any
- **Input**:
  ```ts
  {
    filter?: 'all' | 'replace' | 'turn' | 'operate' | 'error' | 'coverage_missing'
    search?: string
    show_bandages?: boolean          // default false (FR-043)
    due_month?: string | null        // 'YYYY-MM' cross-filter from 24m chart click (FR-039; M0 includes overdue)
    due_action?: 'replace' | 'turn' | null // optional series filter when clicking a month
  }
  ```
  *(Removed `sort_by` parameter — all 4 levels are always sorted in natural numeric order per `FR-042`.)*
- **Output (`MatrixOverviewDto`)**:
  ```ts
  export interface MatrixKpiDto {
    total: number                        // total non-bandage pipes (excluding angle markers)
    replace_total: number                // status_code === 'replace'
    replace_emergency: number            // status_code === 'replace' && is_emergency
    turn_total: number                   // status_code === 'turn'
    operate_total: number                // status_code === 'operate'
    operate_approaching_replace: number  // operate && approaching_action === 'replace'
    operate_approaching_turn: number     // operate && approaching_action === 'turn'
    alert_horizon_label: string          // e.g. "6 мес." or "6–12 мес."
    error_deviation_total: number        // has_deviation === true (thresholds mm / %)
    error_negative_dynamics: number      // has_negative_dynamics === true (last > prev)
    coverage_measured_this_year: number  // measurable non-bandage pipes with >=1 measurement in current year
    coverage_measurable_total: number    // measurable non-bandage pipes total
    coverage_pct: number                 // 0..100 rounded integer
  }

  export interface Forecast24mBucketDto {
    month_key: string      // 'YYYY-MM'
    label: string          // 'ММ.ГГГГ'
    turn_count: number     // pipes scheduled for turn in this month (+ overdue in M0)
    replace_count: number  // pipes scheduled for replace in this month (+ overdue in M0)
    overdue_included: number // count of overdue pipes folded into M0 (0 for M1..M23)
  }
  ```
- **Tree Node Updates (`MatrixPipelineNodeDto`, `MatrixLineNodeDto`, `MatrixPicketNodeDto`)**:
  - Add `due_date: string` (`'ММ.ГГГГ'` or `'—'`, inherited earliest child `due_date_iso` per `FR-041`).
  - Add `due_date_iso: string | null` (`'YYYY-MM-01'` or `null`).

### `pipe:getPassport` (Updated — `FR-044`, `FR-045`, `FR-046`)
- **Role**: any
- **Input**: `{ pipe_id: number }`
- **Output (`PipePassportDto`)**:
  - Retains `pipe`, `repairs`, `measurements`, `thresholds`.
  - Adds `projected_profile`:
    ```ts
    export interface ProjectedPointDto {
      point_index: number
      angle_deg: number
      fact_mm: number | null
      rate_mm_per_year: number | null
      forecast_mm: number | null
    }

    export interface ProjectedProfileDto {
      reference_date: string              // YYYY-MM-DD (always today)
      last_measured_at: string | null     // YYYY-MM-DD
      last_measured_min_mm: number | null
      projected_min_mm: number | null
      limiting_point_index: number | null
      limiting_point_rate: number | null
      points: ProjectedPointDto[]
    }
    ```

### `equipment:updatePipe` (Updated — `FR-047`)
- **Role**: `editor+`
- **Input**: Extended to support all inline passport attributes:
  ```ts
  {
    pipe_id: number
    pv_name: string
    line_name: string
    picket_name: string
    label: string
    group_code: 'К-1' | 'К-2' | 'К-3'
    length_m: number | null
    latitude: string | null
    longitude: string | null
    is_corner: boolean
    is_crossing: boolean
    is_bandage: boolean
    is_measurable: boolean
    custom_period_months: number | null
    add_repair_raw?: string
  }
  ```
- **Output**: Recalculated `PipePassportDto`.

---

## 2. New & Updated Excel Import Channels (`import:*`)

| Channel | Role | Input | Output |
|---|---|---|---|
| `import:previewDeleteUpload` *(new)* | `editor+` | `{ upload_log_id: number }` | `{ upload_log_id: number, file_name: string, measurements_to_delete: number, pipes_to_delete: number, pipes_to_recalculate: number, manual_edits_affected: number, sample_manual_pipes: string[] }` |
| `import:deleteUpload` *(new)* | `editor+` | `{ upload_log_id: number }` | `{ deleted: boolean, deleted_measurements: number, deleted_pipes: number, recalculated_pipes: number }` |
| `import:exportSkippedRows` *(new)* | any | `{ upload_log_id: number, format: 'xlsx' \| 'csv' }` | `{ canceled: boolean, saved_path?: string, rows_exported?: number }` |
| `import:downloadTemplate` *(new)* | any | `void` | `{ canceled: boolean, saved_path?: string }` (generates strict v2 `.xlsx` per `contracts/excel-template-v2.md`: Sheet 1 `Инструкция`, Sheet 2 `ПВ 1` with Data Validation dropdowns) |

- Existing channel `import:runExcelImport` is extended with optional `import_mode?: 'strict_v2' | 'legacy_compat'` (default `'strict_v2'`) and persists `upload_log_id` / `created_by_upload_log_id` across all imported rows (`FR-050`, `FR-051`, `FR-052`). `import:pickExcelFile`, `import:getLogs`, `import:getLogDetail` remain backward-compatible.

---

## 3. Updated Dictionary Channels (`dict:*`)

### `dict:getThresholds` / `dict:saveThresholds` (Updated — `FR-036`)
- `CriticalityGroupDto` adds `emergency_thickness_mm: number`.
- Validation (`dict:saveThresholds`): rejects with `VALIDATION_ERROR` if any group violates `0 <= emergency_thickness_mm <= replace_thickness_mm <= turn_thickness_mm`.

### `dict:getWearConfig` / `dict:saveWearConfig` (Updated — `FR-053`, `FR-054`)
- `WearConfigDto` adds:
  - `pipelines: { id: number; name: string; diameter_mm: number }[]` (all pipelines sorted naturally so UI can render per-pipeline override editor even when no override exists yet);
  - `available_point_counts: number[]` (distinct `points_count` values present in `measurements`, merged with standard presets `[8, 12, 16, 20, 24, 32, 36, 44]`);
  - `point_overrides: WearSectorPointOverrideDto[]` (`{ points_count: number; point_index: number; factor: number }`).
- `dict:saveWearConfig` input adds:
  - `overrides: { scope_level: ScopeLevel; scope_id: number; rate_mm_per_year: number | null }[]` (`null` deletes override and reverts to inherited value);
  - `sectors: Omit<WearSectorProfileDto, 'id'>[]` (validated for complete non-overlapping coverage of `[0°, 360°)`);
  - `point_overrides: WearSectorPointOverrideDto[]` (validated `8 <= points_count <= 44`, `1 <= point_index <= points_count`, `0 <= factor <= 10`).
- **Output**: `{ recalculated_pipes: number }`.
