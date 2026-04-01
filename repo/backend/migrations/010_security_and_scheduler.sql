CREATE TABLE IF NOT EXISTS privacy_access_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actor_id VARCHAR(64) NULL,
  resource_type VARCHAR(120) NOT NULL,
  resource_id VARCHAR(120) NOT NULL,
  field_group VARCHAR(120) NOT NULL,
  reason VARCHAR(255) NOT NULL,
  correlation_id VARCHAR(120) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_privacy_access_actor (actor_id, created_at),
  INDEX idx_privacy_access_resource (resource_type, resource_id, created_at)
);

ALTER TABLE job_run_logs
  ADD COLUMN window_key VARCHAR(160) NULL AFTER job_name,
  ADD COLUMN trigger_mode VARCHAR(32) NOT NULL DEFAULT 'manual_override' AFTER status,
  ADD COLUMN details_json JSON NULL AFTER correlation_id;

ALTER TABLE job_run_logs
  ADD UNIQUE KEY uq_job_run_logs_window (job_name, window_key);
