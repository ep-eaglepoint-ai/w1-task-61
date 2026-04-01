ALTER TABLE request_metrics
  ADD COLUMN correlation_id VARCHAR(120) NULL AFTER path,
  ADD COLUMN actor_id VARCHAR(64) NULL AFTER correlation_id,
  ADD COLUMN session_id VARCHAR(64) NULL AFTER actor_id;

ALTER TABLE request_metrics
  ADD INDEX idx_request_metrics_correlation (correlation_id),
  ADD INDEX idx_request_metrics_actor (actor_id, created_at),
  ADD INDEX idx_request_metrics_session (session_id, created_at);

ALTER TABLE monitoring_rollups
  ADD COLUMN context_samples_json JSON NULL AFTER p95_latency_ms;
