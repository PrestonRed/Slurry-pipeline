PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS criticality_groups (
  code TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  replace_thickness_mm REAL NOT NULL CHECK (replace_thickness_mm >= 0),
  turn_thickness_mm REAL NOT NULL CHECK (turn_thickness_mm >= replace_thickness_mm),
  alert_horizon_months INTEGER NOT NULL CHECK (alert_horizon_months >= 1),
  non_measurable_period_months INTEGER NOT NULL CHECK (non_measurable_period_months >= 1)
);

CREATE TABLE IF NOT EXISTS criticality_levels (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color_token TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  action_label TEXT NOT NULL,
  margin_upper_bound_mm REAL NULL
);

CREATE TABLE IF NOT EXISTS pipelines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  normalized_name TEXT NOT NULL UNIQUE,
  diameter_mm INTEGER NOT NULL DEFAULT 1220,
  section_description TEXT NOT NULL DEFAULT '',
  default_group_code TEXT NOT NULL DEFAULT 'К-1' REFERENCES criticality_groups(code),
  is_auto_created INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pipeline_id INTEGER NOT NULL REFERENCES pipelines(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(pipeline_id, name)
);

CREATE TABLE IF NOT EXISTS pickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  line_id INTEGER NOT NULL REFERENCES lines(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE(line_id, name)
);

CREATE TABLE IF NOT EXISTS pipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  picket_id INTEGER NOT NULL REFERENCES pickets(id) ON DELETE RESTRICT,
  label TEXT NOT NULL,
  length_m REAL NULL,
  latitude TEXT NULL,
  longitude TEXT NULL,
  group_code TEXT NOT NULL DEFAULT 'К-1' REFERENCES criticality_groups(code),
  is_corner INTEGER NOT NULL DEFAULT 0,
  is_crossing INTEGER NOT NULL DEFAULT 0,
  is_bandage INTEGER NOT NULL DEFAULT 0,
  is_angle_marker INTEGER NOT NULL DEFAULT 0,
  is_measurable INTEGER NOT NULL DEFAULT 1,
  custom_period_months INTEGER NULL,
  raw_attributes_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(picket_id, label)
);

CREATE TABLE IF NOT EXISTS upload_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_name TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  uploaded_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'partial', 'failed')),
  sheets_processed INTEGER NOT NULL DEFAULT 0,
  sheets_skipped INTEGER NOT NULL DEFAULT 0,
  rows_loaded INTEGER NOT NULL DEFAULT 0,
  rows_skipped INTEGER NOT NULL DEFAULT 0,
  deviations_count INTEGER NOT NULL DEFAULT 0,
  overwritten_edits_count INTEGER NOT NULL DEFAULT 0,
  report_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS measurements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pipe_id INTEGER NOT NULL REFERENCES pipes(id) ON DELETE CASCADE,
  measured_at TEXT NOT NULL,
  points_count INTEGER NOT NULL CHECK (points_count >= 1 AND points_count <= 44),
  min_thickness_mm REAL NULL,
  source TEXT NOT NULL CHECK (source IN ('import', 'manual')),
  upload_log_id INTEGER NULL REFERENCES upload_logs(id) ON DELETE SET NULL,
  protect_from_import INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(pipe_id, measured_at)
);

CREATE TABLE IF NOT EXISTS measurement_points (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  measurement_id INTEGER NOT NULL REFERENCES measurements(id) ON DELETE CASCADE,
  point_index INTEGER NOT NULL CHECK (point_index >= 1 AND point_index <= 44),
  thickness_mm REAL NULL CHECK (thickness_mm IS NULL OR thickness_mm >= 0),
  imported_thickness_mm REAL NULL,
  is_manual_edit INTEGER NOT NULL DEFAULT 0,
  edit_reason TEXT NULL,
  edited_by TEXT NULL,
  edited_at TEXT NULL,
  deviation_mm REAL NULL,
  deviation_direction TEXT NULL CHECK (deviation_direction IS NULL OR deviation_direction IN ('faster', 'higher')),
  UNIQUE(measurement_id, point_index)
);

CREATE TABLE IF NOT EXISTS repair_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pipe_id INTEGER NOT NULL REFERENCES pipes(id) ON DELETE CASCADE,
  repair_date TEXT NULL,
  raw_date_label TEXT NOT NULL,
  repair_type TEXT NOT NULL CHECK (repair_type IN ('М', 'Р', 'Р/П', 'OTHER')),
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS pipe_statuses (
  pipe_id INTEGER PRIMARY KEY REFERENCES pipes(id) ON DELETE CASCADE,
  status_code TEXT NOT NULL CHECK (status_code IN ('replace', 'turn', 'operate', 'nodata')),
  recommendation TEXT NOT NULL,
  due_date TEXT NOT NULL,
  remaining_months INTEGER NULL,
  min_thickness_mm REAL NULL,
  calc_mode TEXT NOT NULL CHECK (calc_mode IN ('historical', 'normative', 'periodic', 'none')),
  calc_mode_label TEXT NOT NULL,
  effective_rate_text TEXT NOT NULL,
  per_point_rates_json TEXT NOT NULL DEFAULT '[]',
  is_approaching INTEGER NOT NULL DEFAULT 0,
  has_deviation INTEGER NOT NULL DEFAULT 0,
  deviation_summary TEXT NOT NULL DEFAULT '',
  warnings_json TEXT NOT NULL DEFAULT '[]',
  turn_aligned INTEGER NOT NULL DEFAULT 0,
  recalculated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS wear_rate_overrides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope_level TEXT NOT NULL CHECK (scope_level IN ('global', 'pipeline', 'line', 'picket', 'pipe')),
  scope_id INTEGER NOT NULL,
  rate_mm_per_year REAL NOT NULL CHECK (rate_mm_per_year >= 0),
  updated_at TEXT NOT NULL,
  UNIQUE(scope_level, scope_id)
);

CREATE TABLE IF NOT EXISTS wear_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  angular_offset_mode TEXT NOT NULL DEFAULT 'half_step' CHECK (angular_offset_mode IN ('half_step', 'custom')),
  custom_offset_deg REAL NOT NULL DEFAULT 22.5,
  historical_enabled INTEGER NOT NULL DEFAULT 1,
  min_consecutive_years INTEGER NOT NULL DEFAULT 3 CHECK (min_consecutive_years >= 2),
  anomaly_rate_threshold_mm_year REAL NOT NULL DEFAULT 15.0 CHECK (anomaly_rate_threshold_mm_year > 0),
  deviation_threshold_mm REAL NOT NULL DEFAULT 1.5 CHECK (deviation_threshold_mm > 0),
  deviation_threshold_pct REAL NOT NULL DEFAULT 30.0 CHECK (deviation_threshold_pct > 0)
);

CREATE TABLE IF NOT EXISTS wear_sector_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  start_deg REAL NOT NULL,
  end_deg REAL NOT NULL,
  factor REAL NOT NULL CHECK (factor >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS feature_wear_factors (
  feature_key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  factor REAL NOT NULL CHECK (factor >= 0)
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  login TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'editor', 'viewer')),
  account_type TEXT NOT NULL DEFAULT 'local' CHECK (account_type IN ('local', 'ad_preview')),
  is_active INTEGER NOT NULL DEFAULT 1,
  is_current INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS ad_group_mappings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ad_group_dn TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'editor', 'viewer')),
  members_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS audit_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_login TEXT NOT NULL,
  action_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  before_json TEXT NULL,
  after_json TEXT NULL,
  reason TEXT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lines_pipeline ON lines(pipeline_id);
CREATE INDEX IF NOT EXISTS idx_pickets_line ON pickets(line_id);
CREATE INDEX IF NOT EXISTS idx_pipes_picket ON pipes(picket_id);
CREATE INDEX IF NOT EXISTS idx_measurements_pipe_date ON measurements(pipe_id, measured_at);
CREATE INDEX IF NOT EXISTS idx_points_measurement ON measurement_points(measurement_id);
CREATE INDEX IF NOT EXISTS idx_repairs_pipe ON repair_records(pipe_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_records(created_at);
