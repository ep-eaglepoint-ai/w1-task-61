CREATE TABLE IF NOT EXISTS feature_flags (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  flag_key VARCHAR(120) NOT NULL UNIQUE,
  label VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  rollout_percent INT UNSIGNED NOT NULL DEFAULT 0,
  allowed_roles_json JSON NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_feature_flags_status (status)
);

CREATE TABLE IF NOT EXISTS feature_flag_history (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  feature_flag_id VARCHAR(64) NOT NULL,
  action VARCHAR(64) NOT NULL,
  snapshot_json JSON NOT NULL,
  actor_id VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_feature_flag_history_flag FOREIGN KEY (feature_flag_id) REFERENCES feature_flags(id),
  INDEX idx_feature_flag_history_flag (feature_flag_id, created_at)
);

CREATE TABLE IF NOT EXISTS request_metrics (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  method VARCHAR(16) NOT NULL,
  path VARCHAR(255) NOT NULL,
  status_code INT UNSIGNED NOT NULL,
  duration_ms INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_request_metrics_time (created_at)
);

CREATE TABLE IF NOT EXISTS monitoring_rollups (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  window_start_at TIMESTAMP NOT NULL,
  window_end_at TIMESTAMP NOT NULL,
  request_count INT UNSIGNED NOT NULL,
  error_count INT UNSIGNED NOT NULL,
  error_rate_percent DECIMAL(8,2) NOT NULL,
  p95_latency_ms INT UNSIGNED NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_monitoring_rollups_time (created_at)
);

CREATE TABLE IF NOT EXISTS data_cleansing_runs (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  label VARCHAR(160) NOT NULL,
  status VARCHAR(32) NOT NULL,
  row_count INT UNSIGNED NOT NULL,
  valid_count INT UNSIGNED NOT NULL,
  invalid_count INT UNSIGNED NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_data_cleansing_runs_time (created_at)
);

CREATE TABLE IF NOT EXISTS environment_normalized_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  run_id VARCHAR(64) NOT NULL,
  warehouse_name VARCHAR(160) NOT NULL,
  recorded_at TIMESTAMP NOT NULL,
  temperature_c DECIMAL(8,2) NOT NULL,
  humidity_pct DECIMAL(8,2) NOT NULL,
  quality_tag VARCHAR(64) NOT NULL,
  row_status VARCHAR(16) NOT NULL,
  detail VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_environment_normalized_records_run FOREIGN KEY (run_id) REFERENCES data_cleansing_runs(id),
  INDEX idx_environment_normalized_records_run (run_id),
  INDEX idx_environment_normalized_records_warehouse (warehouse_name, recorded_at)
);
