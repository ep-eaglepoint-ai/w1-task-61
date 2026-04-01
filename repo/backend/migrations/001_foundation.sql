CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event_type VARCHAR(120) NOT NULL,
  action VARCHAR(120) NOT NULL,
  actor_id VARCHAR(64) NULL,
  resource_type VARCHAR(120) NOT NULL,
  resource_id VARCHAR(120) NULL,
  summary VARCHAR(255) NOT NULL,
  correlation_id VARCHAR(120) NOT NULL,
  metadata_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_logs_resource (resource_type, resource_id, created_at),
  INDEX idx_audit_logs_actor (actor_id, created_at)
);

CREATE TABLE IF NOT EXISTS job_run_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_name VARCHAR(120) NOT NULL,
  status VARCHAR(60) NOT NULL,
  records_processed INT UNSIGNED NOT NULL DEFAULT 0,
  records_failed INT UNSIGNED NOT NULL DEFAULT 0,
  error_code VARCHAR(120) NULL,
  correlation_id VARCHAR(120) NULL,
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at TIMESTAMP NULL DEFAULT NULL,
  INDEX idx_job_run_logs_name_status (job_name, status, started_at)
);
