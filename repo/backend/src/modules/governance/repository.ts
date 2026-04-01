import type {
  AuditLogSummary,
  DataCleansingRunSummary,
  DataQualityDetail,
  EnvironmentMappingProfileSummary,
  JobRunSummary,
  EnvironmentRecordSummary,
  ExperimentSummary,
  ExperimentVariantSummary,
  FeatureFlagSummary,
  MonitoringContextSample,
  MonitoringRollupSummary,
  PrivacyAccessLogSummary,
  SystemReadinessSummary,
} from '@leaseops/shared'

import type { DatabaseExecutor } from '../../db/client.js'

function parseRoles(value: unknown): string[] {
  if (value == null) {
    return []
  }

  if (typeof value === 'string') {
    return JSON.parse(value) as string[]
  }

  return value as string[]
}

function parseJsonArray<T>(value: unknown): T[] {
  if (value == null) {
    return []
  }

  if (typeof value === 'string') {
    return JSON.parse(value) as T[]
  }

  return value as T[]
}

function parseJsonObject<T>(value: unknown): T {
  if (typeof value === 'string') {
    return JSON.parse(value) as T
  }

  return value as T
}

export async function listAuditLogs(database: DatabaseExecutor): Promise<AuditLogSummary[]> {
  return database.query<AuditLogSummary>(
    `SELECT id, event_type, action, actor_id, resource_type, resource_id, summary, correlation_id, created_at
     FROM audit_logs
     ORDER BY created_at DESC
     LIMIT 50`,
  )
}

export async function listPrivacyAccessLogs(database: DatabaseExecutor): Promise<PrivacyAccessLogSummary[]> {
  return database.query<PrivacyAccessLogSummary>(
    `SELECT id, actor_id, resource_type, resource_id, field_group, reason, correlation_id, created_at
     FROM privacy_access_logs
     ORDER BY created_at DESC
     LIMIT 50`,
  )
}

export async function listJobRuns(database: DatabaseExecutor): Promise<JobRunSummary[]> {
  return database.query<JobRunSummary>(
    `SELECT id, job_name, status, window_key, trigger_mode, records_processed, records_failed, error_code, started_at, finished_at
     FROM job_run_logs
     ORDER BY started_at DESC
     LIMIT 20`,
  )
}

export async function findJobRunByWindow(
  database: DatabaseExecutor,
  jobName: string,
  windowKey: string,
): Promise<JobRunSummary | null> {
  const rows = await database.query<JobRunSummary>(
    `SELECT id, job_name, status, window_key, trigger_mode, records_processed, records_failed, error_code, started_at, finished_at
     FROM job_run_logs
     WHERE job_name = ? AND window_key = ?
     LIMIT 1`,
    [jobName, windowKey],
  )

  return rows[0] ?? null
}

export async function listFeatureFlags(database: DatabaseExecutor): Promise<FeatureFlagSummary[]> {
  const rows = await database.query<Array<FeatureFlagSummary & { allowed_roles: unknown }>[number]>(
    `SELECT id, flag_key, label, status, rollout_percent, allowed_roles_json AS allowed_roles, description, created_at
     FROM feature_flags
     ORDER BY created_at DESC`,
  )

  return rows.map((row) => ({ ...row, allowed_roles: parseRoles(row.allowed_roles) as never }))
}

export async function listExperiments(database: DatabaseExecutor): Promise<ExperimentSummary[]> {
  const experiments = await database.query<Array<Omit<ExperimentSummary, 'variants'>>[number]>(
    `SELECT id, experiment_key, label, status, flag_id, created_at
     FROM experiments
     ORDER BY created_at DESC`,
  )
  const variants = await database.query<Array<ExperimentVariantSummary & { experiment_id: string }>[number]>(
    `SELECT id, experiment_id, \`key\`, label, allocation_percent
     FROM experiment_variants
     ORDER BY experiment_id ASC, allocation_percent DESC, id ASC`,
  )

  const variantsByExperiment = new Map<string, ExperimentVariantSummary[]>()

  for (const variant of variants) {
    const list = variantsByExperiment.get(variant.experiment_id) ?? []
    list.push({
      id: variant.id,
      key: variant.key,
      label: variant.label,
      allocation_percent: Number(variant.allocation_percent),
    })
    variantsByExperiment.set(variant.experiment_id, list)
  }

  return experiments.map((experiment) => ({
    ...experiment,
    variants: variantsByExperiment.get(experiment.id) ?? [],
  }))
}

export async function findExperimentById(database: DatabaseExecutor, experimentId: string): Promise<ExperimentSummary | null> {
  const experiments = await listExperiments(database)
  return experiments.find((experiment) => experiment.id === experimentId) ?? null
}

export async function createExperimentRecord(
  database: DatabaseExecutor,
  input: { id: string; experimentKey: string; label: string; status: string; flagId: string | null; createdBy: string },
): Promise<void> {
  await database.execute(
    `INSERT INTO experiments (id, experiment_key, label, status, flag_id, created_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [input.id, input.experimentKey, input.label, input.status, input.flagId, input.createdBy],
  )
}

export async function createExperimentVariants(
  database: DatabaseExecutor,
  variants: Array<{ id: string; experimentId: string; key: string; label: string; allocationPercent: number }>,
): Promise<void> {
  for (const variant of variants) {
    await database.execute(
      'INSERT INTO experiment_variants (id, experiment_id, `key`, label, allocation_percent) VALUES (?, ?, ?, ?, ?)',
      [variant.id, variant.experimentId, variant.key, variant.label, variant.allocationPercent],
    )
  }
}

export async function findExperimentAssignment(
  database: DatabaseExecutor,
  experimentId: string,
  userId: string,
): Promise<{ experiment_id: string; user_id: string; variant_id: string } | null> {
  const rows = await database.query<{ experiment_id: string; user_id: string; variant_id: string }>(
    `SELECT experiment_id, user_id, variant_id
     FROM experiment_assignments
     WHERE experiment_id = ? AND user_id = ?
     LIMIT 1`,
    [experimentId, userId],
  )

  return rows[0] ?? null
}

export async function createExperimentAssignment(
  database: DatabaseExecutor,
  input: { experimentId: string; userId: string; variantId: string },
): Promise<void> {
  await database.execute(
    `INSERT INTO experiment_assignments (experiment_id, user_id, variant_id)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE variant_id = VALUES(variant_id)`,
    [input.experimentId, input.userId, input.variantId],
  )
}

export async function createFeatureFlagRecord(
  database: DatabaseExecutor,
  input: { id: string; flagKey: string; label: string; description: string; status: string; rolloutPercent: number; allowedRolesJson: string; createdBy: string },
): Promise<void> {
  await database.execute(
    `INSERT INTO feature_flags (id, flag_key, label, description, status, rollout_percent, allowed_roles_json, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [input.id, input.flagKey, input.label, input.description, input.status, input.rolloutPercent, input.allowedRolesJson, input.createdBy],
  )
}

export async function findFeatureFlagById(database: DatabaseExecutor, flagId: string): Promise<FeatureFlagSummary | null> {
  const rows = await listFeatureFlagsByQuery(database, 'WHERE id = ? LIMIT 1', [flagId])
  return rows[0] ?? null
}

async function listFeatureFlagsByQuery(database: DatabaseExecutor, clause: string, values: unknown[]): Promise<FeatureFlagSummary[]> {
  const rows = await database.query<Array<FeatureFlagSummary & { allowed_roles: unknown }>[number]>(
    `SELECT id, flag_key, label, status, rollout_percent, allowed_roles_json AS allowed_roles, description, created_at
     FROM feature_flags ${clause}`,
    values,
  )
  return rows.map((row) => ({ ...row, allowed_roles: parseRoles(row.allowed_roles) as never }))
}

export async function updateFeatureFlagState(
  database: DatabaseExecutor,
  input: { flagId: string; status: string },
): Promise<void> {
  await database.execute('UPDATE feature_flags SET status = ? WHERE id = ?', [input.status, input.flagId])
}

export async function createFeatureFlagHistory(
  database: DatabaseExecutor,
  input: { id: string; featureFlagId: string; action: string; snapshotJson: string; actorId: string },
): Promise<void> {
  await database.execute(
    'INSERT INTO feature_flag_history (id, feature_flag_id, action, snapshot_json, actor_id) VALUES (?, ?, ?, ?, ?)',
    [input.id, input.featureFlagId, input.action, input.snapshotJson, input.actorId],
  )
}

export async function insertRequestMetric(
  database: DatabaseExecutor,
  input: { method: string; path: string; correlationId: string | null; actorId: string | null; sessionId: string | null; statusCode: number; durationMs: number },
): Promise<void> {
  await database.execute(
    'INSERT INTO request_metrics (method, path, correlation_id, actor_id, session_id, status_code, duration_ms) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [input.method, input.path, input.correlationId, input.actorId, input.sessionId, input.statusCode, input.durationMs],
  )
}

export async function getRequestMetricsWindow(
  database: DatabaseExecutor,
  windowStartAt: string,
  windowEndAt: string,
): Promise<Array<MonitoringContextSample & { status_code: number; duration_ms: number }>> {
  return database.query(
    `SELECT correlation_id, actor_id, session_id, method, path, status_code, duration_ms, created_at
     FROM request_metrics
     WHERE created_at BETWEEN ? AND ?
     ORDER BY duration_ms ASC`,
    [windowStartAt, windowEndAt],
  )
}

export async function createMonitoringRollupRecord(
  database: DatabaseExecutor,
  input: { id: string; windowStartAt: string; windowEndAt: string; requestCount: number; errorCount: number; errorRatePercent: number; p95LatencyMs: number; contextSamplesJson: string; createdBy: string },
): Promise<void> {
  await database.execute(
    `INSERT INTO monitoring_rollups (id, window_start_at, window_end_at, request_count, error_count, error_rate_percent, p95_latency_ms, context_samples_json, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [input.id, input.windowStartAt, input.windowEndAt, input.requestCount, input.errorCount, input.errorRatePercent, input.p95LatencyMs, input.contextSamplesJson, input.createdBy],
  )
}

export async function listMonitoringRollups(database: DatabaseExecutor): Promise<MonitoringRollupSummary[]> {
  const rows = await database.query<Array<MonitoringRollupSummary & { context_samples: unknown }>[number]>(
    `SELECT id, window_start_at, window_end_at, request_count, error_count, error_rate_percent, p95_latency_ms, context_samples_json AS context_samples, created_at
     FROM monitoring_rollups
     ORDER BY created_at DESC
     LIMIT 20`,
  )

  return rows.map((row) => ({
    ...row,
    context_samples: parseJsonArray<MonitoringContextSample>(row.context_samples),
  }))
}

export async function createDataCleansingRun(
  database: DatabaseExecutor,
  input: {
    id: string
    label: string
    mappingProfileId: string | null
    sourceTimezone: string
    status: string
    rowCount: number
    validCount: number
    invalidCount: number
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO data_cleansing_runs (id, label, mapping_profile_id, source_timezone, status, row_count, valid_count, invalid_count, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [input.id, input.label, input.mappingProfileId, input.sourceTimezone, input.status, input.rowCount, input.validCount, input.invalidCount, input.createdBy],
  )
}

export async function createEnvironmentRecords(
  database: DatabaseExecutor,
  records: Array<{
    runId: string
    warehouseName: string
    sourceRecordedAt: string | null
    recordedAt: string
    temperatureC: number | null
    humidityPct: number | null
    windSpeedMps: number | null
    precipitationMm: number | null
    qualityTag: string
    qualityTagsJson: string
    rowStatus: string
    detail: string | null
    qualityDetailsJson: string
  }>,
): Promise<void> {
  for (const record of records) {
    await database.execute(
      `INSERT INTO environment_normalized_records (
        run_id, warehouse_name, source_recorded_at, recorded_at, temperature_c, humidity_pct,
        wind_speed_mps, precipitation_mm, quality_tag, quality_tags_json, row_status, detail, quality_details_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.runId,
        record.warehouseName,
        record.sourceRecordedAt,
        record.recordedAt,
        record.temperatureC,
        record.humidityPct,
        record.windSpeedMps,
        record.precipitationMm,
        record.qualityTag,
        record.qualityTagsJson,
        record.rowStatus,
        record.detail,
        record.qualityDetailsJson,
      ],
    )
  }
}

export async function listDataCleansingRuns(database: DatabaseExecutor): Promise<DataCleansingRunSummary[]> {
  return database.query<DataCleansingRunSummary>(
    `SELECT data_cleansing_runs.id, data_cleansing_runs.label, data_cleansing_runs.mapping_profile_id,
            environment_mapping_profiles.name AS mapping_profile_name, data_cleansing_runs.source_timezone,
            data_cleansing_runs.status, data_cleansing_runs.row_count, data_cleansing_runs.valid_count,
            data_cleansing_runs.invalid_count, data_cleansing_runs.created_at
     FROM data_cleansing_runs
     LEFT JOIN environment_mapping_profiles ON environment_mapping_profiles.id = data_cleansing_runs.mapping_profile_id
     ORDER BY data_cleansing_runs.created_at DESC`,
  )
}

export async function listEnvironmentRecords(database: DatabaseExecutor): Promise<EnvironmentRecordSummary[]> {
  const rows = await database.query<Array<EnvironmentRecordSummary & { quality_tags: unknown; quality_details: unknown }>[number]>(
    `SELECT id, run_id, warehouse_name, source_recorded_at, recorded_at, temperature_c, humidity_pct,
            wind_speed_mps, precipitation_mm, quality_tags_json AS quality_tags, row_status,
            quality_details_json AS quality_details
     FROM environment_normalized_records
     ORDER BY created_at DESC
      LIMIT 50`,
  )

  return rows.map((row) => ({
    ...row,
    quality_tags: parseJsonArray<string>(row.quality_tags),
    quality_details: parseJsonArray<DataQualityDetail>(row.quality_details),
  }))
}

export async function listEnvironmentMappingProfiles(database: DatabaseExecutor): Promise<EnvironmentMappingProfileSummary[]> {
  const rows = await database.query<Array<EnvironmentMappingProfileSummary & { field_mapping: unknown }>[number]>(
    `SELECT id, name, source_timezone, temperature_unit, wind_speed_unit, precipitation_unit,
            missing_value_strategy, field_mapping_json AS field_mapping, created_at
     FROM environment_mapping_profiles
     ORDER BY name ASC`,
  )

  return rows.map((row) => ({
    ...row,
    field_mapping: parseJsonObject<EnvironmentMappingProfileSummary['field_mapping']>(row.field_mapping),
  }))
}

export async function findEnvironmentMappingProfileById(
  database: DatabaseExecutor,
  mappingProfileId: string,
): Promise<EnvironmentMappingProfileSummary | null> {
  const rows = await database.query<Array<EnvironmentMappingProfileSummary & { field_mapping: unknown }>[number]>(
    `SELECT id, name, source_timezone, temperature_unit, wind_speed_unit, precipitation_unit,
            missing_value_strategy, field_mapping_json AS field_mapping, created_at
     FROM environment_mapping_profiles
     WHERE id = ?
     LIMIT 1`,
    [mappingProfileId],
  )

  const row = rows[0]

  if (!row) {
    return null
  }

  return {
    ...row,
    field_mapping: parseJsonObject<EnvironmentMappingProfileSummary['field_mapping']>(row.field_mapping),
  }
}

export async function createEnvironmentMappingProfileRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    name: string
    sourceTimezone: string
    temperatureUnit: string
    windSpeedUnit: string
    precipitationUnit: string
    missingValueStrategy: string
    fieldMappingJson: string
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO environment_mapping_profiles (
      id, name, source_timezone, temperature_unit, wind_speed_unit, precipitation_unit, missing_value_strategy, field_mapping_json, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.name,
      input.sourceTimezone,
      input.temperatureUnit,
      input.windSpeedUnit,
      input.precipitationUnit,
      input.missingValueStrategy,
      input.fieldMappingJson,
      input.createdBy,
    ],
  )
}

export function buildSystemReadiness(): SystemReadinessSummary {
  return {
    backup_script_path: 'scripts/backup-db.sh',
    restore_script_path: 'scripts/restore-db.sh',
    release_checklist_path: '',
    security_review_path: '',
    backup_restore_ready: true,
    release_checklist_ready: false,
    regression_commands: ['pnpm typecheck', 'pnpm test', 'pnpm build', 'pnpm exec playwright test'],
  }
}
