# Data Model: Система контроля и прогнозирования износа пульповодов (SQLite Portable MVP)

**Feature**: `001-mvp-wear-control`  
**Engine**: SQLite 3 (via `sql.js` WASM, `PRAGMA foreign_keys = ON`)  
**Naming Convention**: English `snake_case` across all tables, columns, and IPC DTOs.

---

## 1. Entity Relationship Overview

```mermaid
erDiagram
    pipelines ||--o{ lines : contains
    lines ||--o{ pickets : contains
    pickets ||--o{ pipes : contains
    criticality_groups ||--o{ pipes : classifies
    pipes ||--o{ measurements : has
    measurements ||--o{ measurement_points : has
    pipes ||--o{ repair_records : has
    pipes ||--o| pipe_statuses : caches
    upload_logs ||--o{ measurements : imports
    users ||--o{ audit_records : performs
    users ||--o{ upload_logs : uploads
```

---

## 2. Core Equipment Hierarchy (`FR-006…FR-008`)

### `pipelines` (Пульповоды)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PK AUTOINCREMENT` | Stable pipeline ID |
| `name` | `TEXT` | `NOT NULL UNIQUE` | Display name (e.g. `ПВ 1`, `ПВ 2 распределительный`) |
| `normalized_name` | `TEXT` | `NOT NULL UNIQUE` | Normalized key for Excel sheet matching (`пв1`, `пв2`) |
| `diameter_mm` | `INTEGER` | `NOT NULL DEFAULT 1220` | Nominal diameter (`1220`, `325`, `273`) |
| `section_description` | `TEXT` | `NOT NULL DEFAULT ''` | Route description |
| `default_group_code` | `TEXT` | `NOT NULL DEFAULT 'К-1'` | Default criticality group (`К-1`/`К-2`/`К-3`) |
| `is_auto_created` | `INTEGER` | `NOT NULL DEFAULT 0` | `1` if created automatically by Excel import |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC timestamp |

*Seed*: 25 official pipelines from Appendix 1 of Regulation УПКиО (`ПВ 1`..`ПВ 325 Юг правый`).

### `lines` (Линии)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PK AUTOINCREMENT` | Line ID |
| `pipeline_id` | `INTEGER` | `NOT NULL FK -> pipelines(id) ON DELETE RESTRICT` | Parent pipeline |
| `name` | `TEXT` | `NOT NULL` | Line designation (e.g. `Линия 1`) |
| `sort_order` | `INTEGER` | `NOT NULL DEFAULT 0` | Display order |
| *Unique* | | `UNIQUE(pipeline_id, name)` | |

### `pickets` (Пикеты)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PK AUTOINCREMENT` | Picket ID |
| `line_id` | `INTEGER` | `NOT NULL FK -> lines(id) ON DELETE RESTRICT` | Parent line |
| `name` | `TEXT` | `NOT NULL` | Picket label (e.g. `ПК 0 (Стена ПНС)`, `ПК 1`) |
| `sort_order` | `INTEGER` | `NOT NULL DEFAULT 0` | Track order |
| *Unique* | | `UNIQUE(line_id, name)` | |

### `pipes` (Трубы)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PK AUTOINCREMENT` | Pipe ID |
| `picket_id` | `INTEGER` | `NOT NULL FK -> pickets(id) ON DELETE RESTRICT` | Parent picket (mutable on transfer/drag-and-drop) |
| `label` | `TEXT` | `NOT NULL` | Designation (`1,0,1`, `1,1,2 переезд`, `Бандаж (1,0)`) |
| `length_m` | `REAL` | `NULL` | Pipe length in meters |
| `latitude` | `TEXT` | `NULL` | Preserved raw string with leading zeros |
| `longitude` | `TEXT` | `NULL` | Preserved raw string with leading zeros |
| `group_code` | `TEXT` | `NOT NULL FK -> criticality_groups(code)` | `К-1`, `К-2`, `К-3` |
| `is_corner` | `INTEGER` | `NOT NULL DEFAULT 0` | Corner pipe flag (`CR-5`) |
| `is_crossing` | `INTEGER` | `NOT NULL DEFAULT 0` | Road/rail crossing flag |
| `is_bandage` | `INTEGER` | `NOT NULL DEFAULT 0` | Coupling/bandage (no UT measurement) |
| `is_angle_marker` | `INTEGER` | `NOT NULL DEFAULT 0` | Special `УГОЛ` marker row |
| `is_measurable` | `INTEGER` | `NOT NULL DEFAULT 1` | `0` for buried/non-measurable pipes (`FR-7.8`) |
| `custom_period_months` | `INTEGER` | `NULL` | Optional override for non-measurable replacement period |
| `raw_attributes_json` | `TEXT` | `NOT NULL DEFAULT '{}'` | Unrecognized Excel suffixes / extra columns |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC |
| `updated_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC |
| *Unique* | | `UNIQUE(picket_id, label)` | Uniqueness within picket (`FR-006`) |

*Deletion rule (`FR-008`)*: Foreign keys use `ON DELETE RESTRICT` by default. Normal delete checks child counts and returns dependency details; explicit cascade delete executes inside a transaction deleting children in bottom-up order. Transfer / drag-and-drop updates `picket_id` / `line_id` / `pipeline_id` cleanly while preserving all linked `measurements`, `measurement_points`, and `repair_records`.

---

## 3. Measurements, Repairs & Materialized Status (`FR-016…FR-034`)

### `measurements` (Замеры толщинометрии)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PK AUTOINCREMENT` | Measurement ID |
| `pipe_id` | `INTEGER` | `NOT NULL FK -> pipes(id) ON DELETE CASCADE` | Target pipe |
| `measured_at` | `TEXT` | `NOT NULL` | Measurement date `YYYY-MM-DD` |
| `points_count` | `INTEGER` | `NOT NULL` | Number of points $N \in [8, 44]$ |
| `min_thickness_mm` | `REAL` | `NULL` | Minimum measured thickness (excluding `NULL` «Нет доступа») |
| `source` | `TEXT` | `NOT NULL` | `'import'` \| `'manual'` |
| `upload_log_id` | `INTEGER` | `NULL FK -> upload_logs(id) ON DELETE SET NULL` | Source import batch |
| `protect_from_import` | `INTEGER` | `NOT NULL DEFAULT 0` | `1` prevents Excel re-import from overwriting manual edits (`CR-3`) |
| `created_by` | `TEXT` | `NOT NULL` | Author login/name |
| `created_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC |
| *Unique* | | `UNIQUE(pipe_id, measured_at)` | One measurement per pipe per date |

### `measurement_points` (Точки замера `Т.1…Т.N`)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PK AUTOINCREMENT` | Point ID |
| `measurement_id` | `INTEGER` | `NOT NULL FK -> measurements(id) ON DELETE CASCADE` | Parent measurement |
| `point_index` | `INTEGER` | `NOT NULL` | 1-based index `1..N` |
| `thickness_mm` | `REAL` | `NULL` | Current value (`NULL` = «Нет доступа»), rounded to `0.01` |
| `imported_thickness_mm` | `REAL` | `NULL` | Immutable original imported value (`CR-3`) |
| `is_manual_edit` | `INTEGER` | `NOT NULL DEFAULT 0` | `1` if edited in UI |
| `edit_reason` | `TEXT` | `NULL` | Mandatory audit reason for manual edit (`CR-3`) |
| `edited_by` | `TEXT` | `NULL` | Editor login/name |
| `edited_at` | `TEXT` | `NULL` | ISO-8601 UTC |
| `deviation_mm` | `REAL` | `NULL` | $\Delta_i = \text{fact} - \text{forecast}$ (`CR-4`) |
| `deviation_direction` | `TEXT` | `NULL` | `'faster'` \| `'higher'` \| `NULL` |
| *Unique* | | `UNIQUE(measurement_id, point_index)` | |

### `repair_records` (История ремонтов)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `INTEGER` | `PK AUTOINCREMENT` | Repair ID |
| `pipe_id` | `INTEGER` | `NOT NULL FK -> pipes(id) ON DELETE CASCADE` | Target pipe |
| `repair_date` | `TEXT` | `NULL` | Normalized `YYYY-MM-DD` (or `YYYY-MM-01` for month-only) |
| `raw_date_label` | `TEXT` | `NOT NULL` | Original shop-floor text (`окт.20`, `06.23`, `2022`) |
| `repair_type` | `TEXT` | `NOT NULL` | `'М'` \| `'Р'` \| `'Р/П'` \| `'OTHER'` |
| `note` | `TEXT` | `NOT NULL DEFAULT ''` | Unrecognized or free-text remark |

### `pipe_statuses` (Материализованный кэш расчёта `FR-7`)
| Column | Type | Constraints | Description |
|---|---|---|---|
| `pipe_id` | `INTEGER` | `PK FK -> pipes(id) ON DELETE CASCADE` | One cached status per pipe |
| `status_code` | `TEXT` | `NOT NULL` | `'replace'` \| `'turn'` \| `'operate'` \| `'nodata'` |
| `recommendation` | `TEXT` | `NOT NULL` | Russian recommendation text |
| `due_date` | `TEXT` | `NOT NULL` | `'Просрочено'`, `'Срочно'`, `'ММ.ГГГГ'`, or `'—'` |
| `remaining_months` | `INTEGER` | `NULL` | Minimum remaining months across active points |
| `min_thickness_mm` | `REAL` | `NULL` | Latest effective minimum thickness |
| `calc_mode` | `TEXT` | `NOT NULL` | `'historical'` \| `'normative'` \| `'periodic'` \| `'none'` |
| `calc_mode_label` | `TEXT` | `NOT NULL` | Clean business Russian mode label |
| `effective_rate_text` | `TEXT` | `NOT NULL` | Summary rate display |
| `per_point_rates_json` | `TEXT` | `NOT NULL DEFAULT '[]'` | Computed $V_i$ (mm/year) and $\theta_i$ per point |
| `is_approaching` | `INTEGER` | `NOT NULL DEFAULT 0` | Remaining months $\le N$ horizon |
| `has_deviation` | `INTEGER` | `NOT NULL DEFAULT 0` | Any point exceeds `CR-4` threshold |
| `deviation_summary` | `TEXT` | `NOT NULL DEFAULT ''` | Human-readable deviation summary |
| `warnings_json` | `TEXT` | `NOT NULL DEFAULT '[]'` | Array of calculation/history warnings (`CR-6`) |
| `turn_aligned` | `INTEGER` | `NOT NULL DEFAULT 0` | `1` if 180° pre-turn alignment was applied |
| `recalculated_at` | `TEXT` | `NOT NULL` | ISO-8601 UTC |

---

## 4. Configurable Dictionaries (`FR-009…FR-015`, `NFR-7`)

### `criticality_groups` (Критические толщины К-1 / К-2 / К-3)
- `code` (`PK`: `'К-1'`, `'К-2'`, `'К-3'`), `description`, `replace_thickness_mm` (`REAL`), `turn_thickness_mm` (`REAL`, `CHECK (turn_thickness_mm >= replace_thickness_mm)`), `alert_horizon_months` (`INTEGER`), `non_measurable_period_months` (`INTEGER`).

### `criticality_levels` (Уровни критичности и цвета)
- `code` (`PK`: `'replace'`, `'turn'`, `'operate'`, `'nodata'`), `name`, `color_token`, `sort_order`, `action_label`, `margin_upper_bound_mm` (`REAL NULL`).

### `wear_rate_overrides` (5-уровневый каскад скоростей износа)
- `id` (`PK`), `scope_level` (`'global'` \| `'pipeline'` \| `'line'` \| `'picket'` \| `'pipe'`), `scope_id` (`INTEGER`, `0` for global), `rate_mm_per_year` (`REAL NOT NULL CHECK (rate_mm_per_year >= 0)`), `updated_at`.
- `UNIQUE(scope_level, scope_id)`. Seed: `('global', 0, 4.5)`.

### `wear_settings` (Глобальные настройки расчёта: CR-1, CR-4, CR-6)
- Singleton row (`id = 1`): `angular_offset_mode` (`'half_step'` \| `'custom'`), `custom_offset_deg` (`REAL`), `historical_enabled` (`INTEGER DEFAULT 1`), `min_consecutive_years` (`INTEGER DEFAULT 3`), `anomaly_rate_threshold_mm_year` (`REAL DEFAULT 15.0`), `deviation_threshold_mm` (`REAL DEFAULT 1.5`), `deviation_threshold_pct` (`REAL DEFAULT 30.0`).

### `wear_sector_profiles` (Секторный профиль износа CR-2)
- `id` (`PK`), `name`, `start_deg` (`REAL`), `end_deg` (`REAL`), `factor` (`REAL CHECK (factor >= 0)`), `sort_order`.
- Default seed: 4 symmetric sectors covering `0°..360°` (`315°..45°` top, `45°..135°` right, `135°..225°` bottom, `225°..315°` left) all initialized to `factor = 1.0`.

### `feature_wear_factors` (Коэффициенты признаков CR-5)
- `feature_key` (`PK`: `'is_corner'`, `'is_crossing'`, extensible), `label`, `factor` (`REAL CHECK (factor >= 0)`). Default seed: `1.0`.

---

## 5. Users, Access, Upload Journal & Audit (`FR-001…FR-004`, `FR-021`, `FR-034`)

### `users` (Локальные профили и активная сессия портативного MVP)
- `id` (`PK`), `login` (`UNIQUE`), `full_name`, `role` (`'admin'` \| `'editor'` \| `'viewer'`), `account_type` (`'local'` \| `'ad_preview'`), `is_active` (`INTEGER DEFAULT 1`), `is_current` (`INTEGER DEFAULT 0`).

### `ad_group_mappings` (Настройки соответствия групп AD/LDAP)
- `id` (`PK`), `ad_group_dn` (`UNIQUE`), `role` (`'admin'` \| `'editor'` \| `'viewer'`), `members_count` (`INTEGER DEFAULT 0`).

### `upload_logs` (Журнал загрузок Excel)
- `id` (`PK`), `file_name`, `uploaded_by`, `uploaded_at`, `status` (`'success'` \| `'partial'` \| `'failed'`), `sheets_processed`, `sheets_skipped`, `rows_loaded`, `rows_skipped`, `deviations_count`, `overwritten_edits_count`, `report_json` (full structured report with sheet details, skipped rows, CR-3 overwritten edits, CR-4 deviations).

### `audit_records` (Неизменяемый журнал изменений)
- `id` (`PK`), `actor_login`, `action_type`, `entity_type`, `entity_id`, `before_json`, `after_json`, `reason`, `created_at`.

### `schema_migrations`
- `version` (`TEXT PK`), `applied_at` (`TEXT NOT NULL`).
