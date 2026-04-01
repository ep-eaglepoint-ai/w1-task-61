INSERT INTO job_run_logs (
  job_name,
  status,
  records_processed,
  records_failed,
  error_code,
  correlation_id,
  finished_at
) VALUES (
  'foundation_seed',
  'completed',
  0,
  0,
  NULL,
  'seed_foundation',
  CURRENT_TIMESTAMP
);
