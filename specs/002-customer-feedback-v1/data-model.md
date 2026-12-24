# Data Model Delta: Доработка MVP по замечаниям заказчика (`002-customer-feedback-v1`)

**Feature**: `002-customer-feedback-v1`  
**Engine**: SQLite 3 (`sql.js` WASM, `PRAGMA foreign_keys = ON`)  
**Migration**: Forward-only SQL migration `app/electron/migrations/003_feedback_v1.sql` (builds on `001_initial_schema.sql` and `002_seed_defaults.sql`).  
**Naming Convention**: English `snake_case` across all tables, columns, and IPC DTOs.

---

## 1. Entity Relationship Delta Overview

```mermaid
erDiagram
    criticality_groups ||--o{ pipes : classifies
    upload_logs ||--o{ measurements : imports
    upload_logs ||--o{ pipes : creates
    upload_logs ||--o{ repair_records : creates
    pipes ||--o| pipe_statuses : caches
    wear_sector_profiles {
        int id PK
        text name
        real start_deg
        real end_deg
        real factor
        int sort_order
    }
    wear_sector_point_overrides {
        int points_count PK
        int point_index PK
        real factor
    }
```

---

## 2. Modified Tables (Migration `003_feedback_v1.sql`)

### `criticality_groups` (Расширение: аварийный порог `FR-036`)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `emergency_thickness_mm` *(new)* | `REAL` | `NOT NULL DEFAULT 3.0 CHECK (emergency_thickness_mm >= 0 AND emergency_thickness_mm <= replace_thickness_mm)` | Emergency wall thickness threshold in mm |

- **Backfill / Seed defaults in `003_feedback_v1.sql`**:
  - `К-1`: `emergency_thickness_mm = MAX(0, replace_thickness_mm - 1.0)` (default `4.0` when `replace_thickness_mm = 5.0`)
  - `К-2`: `emergency_thickness_mm = MAX(0, replace_thickness_mm - 1.0)` (default `3.0` when `replace_thickness_mm = 4.0`)
  - `К-3`: `emergency_thickness_mm = MAX(0, replace_thickness_mm - 1.0)` (default `3.0` when `replace_thickness_mm = 4.0`)
- **Cross-field validation rule (`FR-036`)**:
  `0 <= criticality_groups.emergency_thickness_mm <= criticality_groups.replace_thickness_mm <= criticality_groups.turn_thickness_mm`.

---

### `pipe_statuses` (Расширение: свежесть даты, аварийность, отрицательная динамика, горизонт и прогнозные точки `FR-037`, `FR-041`, `FR-044`, `FR-045`, `FR-046`)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `reference_date` *(new)* | `TEXT` | `NOT NULL DEFAULT '1970-01-01'` | Calendar date `YYYY-MM-DD` on which status & projection were calculated (`FR-044`) |
| `is_emergency` *(new)* | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (is_emergency IN (0, 1))` | `1` if `min_thickness_mm <= criticality_groups.emergency_thickness_mm` (`FR-037`) |
| `has_negative_dynamics` *(new)* | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (has_negative_dynamics IN (0, 1))` | `1` if any point in latest measurement strictly exceeds preceding post-install measurement (`fact > prev`) (`FR-037`) |
| `approaching_action` *(new)* | `TEXT` | `NULL CHECK (approaching_action IS NULL OR approaching_action IN ('replace', 'turn'))` | Action expected within `alert_horizon_months` for `'operate'` pipes (`FR-037`, `FR-038`) |
| `next_action_code` *(new)* | `TEXT` | `NULL CHECK (next_action_code IS NULL OR next_action_code IN ('replace', 'turn'))` | Nearest scheduled action used for 24-month forecast chart bucketing (`FR-039`) |
| `due_date_iso` *(new)* | `TEXT` | `NULL` | Chronologically sortable month `YYYY-MM-01` (or `NULL` when indeterminable), driving `ММ.ГГГГ` display and upward min-inheritance (`FR-041`) |
| `limiting_point_index` *(new)* | `INTEGER` | `NULL CHECK (limiting_point_index IS NULL OR (limiting_point_index >= 1 AND limiting_point_index <= 44))` | 1-based point index `k` yielding `min_thickness_mm` (`FR-046`) |
| `last_measured_at` *(new)* | `TEXT` | `NULL` | Date `YYYY-MM-DD` of latest post-install measurement (`FR-046`) |
| `last_measured_min_mm` *(new)* | `REAL` | `NULL` | Raw minimum measured thickness on `last_measured_at` (`FR-046`) |
| `projected_points_json` *(new)* | `TEXT` | `NOT NULL DEFAULT '[]'` | JSON array of `{ point_index, angle_deg, fact_mm, rate_mm_per_year, forecast_mm }` on `reference_date` (`FR-045`) |

- **Display format rule (`FR-041`)**:
  - `pipe_statuses.due_date` stores `ММ.ГГГГ` derived from `pipe_statuses.due_date_iso`, or `'—'` when `due_date_iso IS NULL`. Strings `'Просрочено'` and `'Срочно'` are no longer emitted in the `Срок ТОиР` column.

---

### Upload Batch Provenance Columns (`FR-051`)
Added to enable transactional rollback of an uploaded Excel file without corrupting data from other uploads:

| Table | New Column | Constraints | Description |
|---|---|---|---|
| `pipelines` | `created_by_upload_log_id` | `INTEGER NULL REFERENCES upload_logs(id) ON DELETE SET NULL` | Set when auto-created by an upload batch |
| `lines` | `created_by_upload_log_id` | `INTEGER NULL REFERENCES upload_logs(id) ON DELETE SET NULL` | Set when created by an upload batch |
| `pickets` | `created_by_upload_log_id` | `INTEGER NULL REFERENCES upload_logs(id) ON DELETE SET NULL` | Set when created by an upload batch |
| `pipes` | `created_by_upload_log_id` | `INTEGER NULL REFERENCES upload_logs(id) ON DELETE SET NULL` | Set when created by an upload batch |
| `repair_records` | `created_by_upload_log_id` | `INTEGER NULL REFERENCES upload_logs(id) ON DELETE SET NULL` | Set when created by an upload batch |

- **Existing column enforced**: `measurements.upload_log_id` (`INTEGER NULL REFERENCES upload_logs(id) ON DELETE SET NULL`) MUST now be populated on every imported measurement row (previously left `NULL`).
- **Indexes added in `003_feedback_v1.sql`**:
  - `idx_measurements_upload_log ON measurements(upload_log_id)`
  - `idx_pipes_upload_log ON pipes(created_by_upload_log_id)`
  - `idx_repairs_upload_log ON repair_records(created_by_upload_log_id)`

---

## 3. New Table (Migration `003_feedback_v1.sql`)

### `wear_sector_point_overrides` (Точечные переопределения коэффициента износа для заданного `N`, `FR-054`)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `points_count` | `INTEGER` | `NOT NULL CHECK (points_count >= 8 AND points_count <= 44)` | Number of control points $N$ on pipe circumference |
| `point_index` | `INTEGER` | `NOT NULL CHECK (point_index >= 1 AND point_index <= points_count)` | 1-based point index `1..N` |
| `factor` | `REAL` | `NOT NULL CHECK (factor >= 0 AND factor <= 10)` | Explicit wear multiplier override for `(points_count, point_index)` |
| `updated_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |
| *Primary Key* | | `PRIMARY KEY (points_count, point_index)` | Unique override per `(N, point_index)` |

- **Precedence rule (`FR-054`)**:
  In normative wear mode for a pipe with `N` points and point `i`:
  1. If `wear_sector_point_overrides` has a row for `(N, i)`, use `wear_sector_point_overrides.factor`.
  2. Otherwise, resolve `wear_sector_profiles.factor` by clockwise angle `θ_i` (`computePointAngle`).
- **Sector coverage validation rule (`FR-054`)**:
  All rows in `wear_sector_profiles` MUST satisfy `0 <= start_deg < 360`, `0 <= end_deg <= 360`, `start_deg !== end_deg`, `factor >= 0`, and together MUST cover the entire circle `[0°, 360°)` with zero overlaps and zero gaps (tolerance `0.01°`).

---

## 4. State Transitions & Invariants

1. **Date-Fresh Recalculation Invariant (`FR-044`)**:
   - Any read of matrix overview or pipe passport checks `reference_date === currentLocalDateIso()`.
   - When `reference_date < currentLocalDateIso()`, `RecalculationService` recomputes stale pipes atomically before returning DTOs.
2. **Bandage Uniqueness & Matrix Visibility Invariant (`FR-043`)**:
   - During Excel import, bandage rows inside a picket receive sequential labels `Бандаж №1`, `Бандаж №2`, … (`pipes.is_bandage = 1`, `pipes.is_measurable = 0`).
   - Matrix overview excludes `pipes.is_bandage = 1` by default (KPI counters, 24-month chart, tree rows, and upward `due_date_iso` inheritance ignore bandages).
   - Equipment directory (`EquipmentPage`) includes all bandages for full topology management.
3. **Upload Rollback State Transition (`FR-051`)**:
   - `upload_logs` record exists → `DELETE` triggered by `editor+`:
     1. Collect `affected_pipe_ids` from `measurements WHERE upload_log_id = ?` and `repair_records WHERE created_by_upload_log_id = ?`.
     2. Delete `measurements WHERE upload_log_id = ?` (cascades `measurement_points`).
     3. Delete `repair_records WHERE created_by_upload_log_id = ?`.
     4. Delete `pipes WHERE created_by_upload_log_id = ? AND id NOT IN (SELECT DISTINCT pipe_id FROM measurements)`.
     5. Delete empty `pickets` / `lines` / `pipelines` created by `upload_log_id` that have zero remaining children.
     6. Recalculate remaining pipes in `affected_pipe_ids`.
     7. Delete row from `upload_logs` and insert immutable `audit_records` entry (`action_type = 'excel_import_delete'`).
