PRAGMA foreign_keys = ON;

-- 1. Criticality groups: emergency wall thickness threshold (FR-036)
ALTER TABLE criticality_groups
  ADD COLUMN emergency_thickness_mm REAL NOT NULL DEFAULT 3.0
  CHECK (emergency_thickness_mm >= 0 AND emergency_thickness_mm <= replace_thickness_mm);

UPDATE criticality_groups
   SET emergency_thickness_mm = MAX(0.0, replace_thickness_mm - 1.0);

-- 2. Pipe statuses: date-fresh tracking, emergency, negative dynamics, horizon split, due_date_iso, projected profile (FR-037..FR-046)
ALTER TABLE pipe_statuses
  ADD COLUMN reference_date TEXT NOT NULL DEFAULT '1970-01-01';

ALTER TABLE pipe_statuses
  ADD COLUMN is_emergency INTEGER NOT NULL DEFAULT 0
  CHECK (is_emergency IN (0, 1));

ALTER TABLE pipe_statuses
  ADD COLUMN has_negative_dynamics INTEGER NOT NULL DEFAULT 0
  CHECK (has_negative_dynamics IN (0, 1));

ALTER TABLE pipe_statuses
  ADD COLUMN approaching_action TEXT NULL
  CHECK (approaching_action IS NULL OR approaching_action IN ('replace', 'turn'));

ALTER TABLE pipe_statuses
  ADD COLUMN next_action_code TEXT NULL
  CHECK (next_action_code IS NULL OR next_action_code IN ('replace', 'turn'));

ALTER TABLE pipe_statuses
  ADD COLUMN due_date_iso TEXT NULL;

ALTER TABLE pipe_statuses
  ADD COLUMN limiting_point_index INTEGER NULL
  CHECK (limiting_point_index IS NULL OR (limiting_point_index >= 1 AND limiting_point_index <= 44));

ALTER TABLE pipe_statuses
  ADD COLUMN last_measured_at TEXT NULL;

ALTER TABLE pipe_statuses
  ADD COLUMN last_measured_min_mm REAL NULL;

ALTER TABLE pipe_statuses
  ADD COLUMN projected_points_json TEXT NOT NULL DEFAULT '[]';

-- 3. Upload batch provenance columns for transactional rollback (FR-051)
ALTER TABLE pipelines
  ADD COLUMN created_by_upload_log_id INTEGER NULL REFERENCES upload_logs(id) ON DELETE SET NULL;

ALTER TABLE lines
  ADD COLUMN created_by_upload_log_id INTEGER NULL REFERENCES upload_logs(id) ON DELETE SET NULL;

ALTER TABLE pickets
  ADD COLUMN created_by_upload_log_id INTEGER NULL REFERENCES upload_logs(id) ON DELETE SET NULL;

ALTER TABLE pipes
  ADD COLUMN created_by_upload_log_id INTEGER NULL REFERENCES upload_logs(id) ON DELETE SET NULL;

ALTER TABLE repair_records
  ADD COLUMN created_by_upload_log_id INTEGER NULL REFERENCES upload_logs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_measurements_upload_log ON measurements(upload_log_id);
CREATE INDEX IF NOT EXISTS idx_pipes_upload_log ON pipes(created_by_upload_log_id);
CREATE INDEX IF NOT EXISTS idx_repairs_upload_log ON repair_records(created_by_upload_log_id);

-- 4. Per-point wear multiplier overrides for arbitrary N (FR-054)
CREATE TABLE IF NOT EXISTS wear_sector_point_overrides (
  points_count INTEGER NOT NULL CHECK (points_count >= 8 AND points_count <= 44),
  point_index INTEGER NOT NULL CHECK (point_index >= 1 AND point_index <= points_count),
  factor REAL NOT NULL CHECK (factor >= 0 AND factor <= 10),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (points_count, point_index)
);
