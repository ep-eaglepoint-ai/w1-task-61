import crypto from 'node:crypto'

import type {
  AuthenticatedUser,
  AuditLogSummary,
  DataCleansingRunSummary,
  DataQualityDetail,
  EnvironmentFieldKey,
  EnvironmentImportPayload,
  EnvironmentMappingProfileCreatePayload,
  EnvironmentMappingProfileSummary,
  EnvironmentRecordSummary,
  ExperimentAssignmentSummary,
  ExperimentCreatePayload,
  ExperimentSummary,
  FeatureFlagEvaluationSummary,
  FeatureFlagActionPayload,
  FeatureFlagCreatePayload,
  FeatureFlagSummary,
  MissingValueStrategy,
  MonitoringContextSample,
  MonitoringRollupSummary,
  PrivacyAccessLogSummary,
  ScheduledJobStatusSummary,
  SystemReadinessSummary,
} from '@leaseops/shared'

import type { AppConfig } from '../../config.js'
import type { DatabaseClient } from '../../db/client.js'
import { HttpError } from '../../lib/http-error.js'
import { writeAuditLog } from '../audit/service.js'
import {
  buildSystemReadiness,
  createDataCleansingRun,
  createEnvironmentMappingProfileRecord,
  createEnvironmentRecords,
  createExperimentAssignment,
  createExperimentRecord,
  createExperimentVariants,
  createFeatureFlagHistory,
  createFeatureFlagRecord,
  createMonitoringRollupRecord,
  findEnvironmentMappingProfileById,
  findExperimentAssignment,
  findFeatureFlagById,
  getRequestMetricsWindow,
  listAuditLogs,
  listDataCleansingRuns,
  listEnvironmentMappingProfiles,
  listEnvironmentRecords,
  listExperiments,
  listFeatureFlags,
  listJobRuns,
  listMonitoringRollups,
  listPrivacyAccessLogs,
  updateFeatureFlagState,
} from './repository.js'

export interface GovernanceServiceContext {
  database: DatabaseClient
  config?: Pick<AppConfig, 'scheduler'>
  now?: () => Date
}

type GovernanceActor = Pick<AuthenticatedUser, 'id' | 'roles'> | { userId: string; roles: string[] }

function now(context: GovernanceServiceContext): Date {
  return context.now ? context.now() : new Date()
}

function toDb(value: Date): string {
  return value.toISOString().slice(0, 19).replace('T', ' ')
}

function toDbFromIso(value?: string): string | null {
  return value ? value.slice(0, 19).replace('T', ' ') : null
}

function toActor(actor: GovernanceActor) {
  return 'userId' in actor
    ? actor
    : {
        userId: actor.id,
        roles: actor.roles,
      }
}

function getDeterministicBucket(userId: string, key: string): number {
  const digest = crypto.createHash('sha256').update(`${userId}:${key}`).digest('hex').slice(0, 8)
  return (parseInt(digest, 16) % 10_000) / 100
}

function evaluateFlagForActor(flag: FeatureFlagSummary, actor: ReturnType<typeof toActor>): FeatureFlagEvaluationSummary {
  const bucketPercent = getDeterministicBucket(actor.userId, flag.flag_key)

  if (flag.status !== 'active') {
    return {
      flag_id: flag.id,
      flag_key: flag.flag_key,
      label: flag.label,
      status: flag.status,
      enabled: false,
      reason: 'flag_not_active',
      rollout_percent: flag.rollout_percent,
      bucket_percent: bucketPercent,
    }
  }

  if (flag.allowed_roles.length > 0 && !flag.allowed_roles.some((role) => actor.roles.includes(role))) {
    return {
      flag_id: flag.id,
      flag_key: flag.flag_key,
      label: flag.label,
      status: flag.status,
      enabled: false,
      reason: 'role_not_allowed',
      rollout_percent: flag.rollout_percent,
      bucket_percent: bucketPercent,
    }
  }

  if (bucketPercent >= flag.rollout_percent) {
    return {
      flag_id: flag.id,
      flag_key: flag.flag_key,
      label: flag.label,
      status: flag.status,
      enabled: false,
      reason: 'outside_rollout',
      rollout_percent: flag.rollout_percent,
      bucket_percent: bucketPercent,
    }
  }

  return {
    flag_id: flag.id,
    flag_key: flag.flag_key,
    label: flag.label,
    status: flag.status,
    enabled: true,
    reason: 'enabled',
    rollout_percent: flag.rollout_percent,
    bucket_percent: bucketPercent,
  }
}

function selectExperimentVariant(experiment: ExperimentSummary, bucketPercent: number) {
  let cursor = 0

  for (const variant of experiment.variants) {
    cursor += Number(variant.allocation_percent)

    if (bucketPercent < cursor) {
      return variant
    }
  }

  return experiment.variants[experiment.variants.length - 1] ?? null
}

function getLocalParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })

  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]))

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  }
}

function zonedTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  const guess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0))
  const offset = getTimeZoneOffsetMs(guess, timeZone)
  return new Date(guess.getTime() - offset)
}

function assertValidTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
  } catch {
    throw new HttpError(422, 'VALIDATION_ERROR', 'source_timezone must be a valid IANA timezone identifier.')
  }
}

function buildMonitoringContextSamples(
  metrics: Array<MonitoringContextSample & { status_code: number; duration_ms: number }>,
): MonitoringContextSample[] {
  const seen = new Set<string>()
  const samples: MonitoringContextSample[] = []

  for (const metric of metrics) {
    if (!metric.correlation_id) {
      continue
    }

    const key = `${metric.correlation_id}:${metric.path}:${metric.status_code}`

    if (seen.has(key)) {
      continue
    }

    seen.add(key)
    samples.push({
      correlation_id: metric.correlation_id,
      actor_id: metric.actor_id,
      session_id: metric.session_id,
      method: metric.method,
      path: metric.path,
      status_code: metric.status_code,
      created_at: metric.created_at,
    })

    if (samples.length >= 5) {
      break
    }
  }

  return samples
}

export async function getAuditLogs(context: GovernanceServiceContext): Promise<AuditLogSummary[]> {
  return listAuditLogs(context.database)
}

export async function getPrivacyAccessLogs(context: GovernanceServiceContext): Promise<PrivacyAccessLogSummary[]> {
  return listPrivacyAccessLogs(context.database)
}

function nextDailyOccurrence(base: Date, hour: number, minute: number, timeZone: string): string {
  const local = getLocalParts(base, timeZone)
  let next = zonedTimeToUtc(local.year, local.month, local.day, hour, minute, timeZone)

  if (next.getTime() <= base.getTime()) {
    next = zonedTimeToUtc(local.year, local.month, local.day + 1, hour, minute, timeZone)
  }

  return next.toISOString()
}

function nextMonthlyOccurrence(base: Date, day: number, hour: number, minute: number, timeZone: string): string {
  const local = getLocalParts(base, timeZone)
  let next = zonedTimeToUtc(local.year, local.month, day, hour, minute, timeZone)

  if (next.getTime() <= base.getTime()) {
    next = zonedTimeToUtc(local.year, local.month + 1, day, hour, minute, timeZone)
  }

  return next.toISOString()
}

export async function getScheduledJobStatus(context: GovernanceServiceContext): Promise<ScheduledJobStatusSummary> {
  const base = now(context)
  const timezone = context.config?.scheduler.businessTimezone ?? 'UTC'

  return {
    inventory_snapshot_next_at: nextDailyOccurrence(base, 2, 0, timezone),
    monthly_billing_next_at: nextMonthlyOccurrence(base, 1, 0, 5, timezone),
    penalty_evaluation_next_at: nextDailyOccurrence(base, 0, 15, timezone),
    timezone,
    recent_runs: await listJobRuns(context.database),
  }
}

export async function getFeatureFlags(context: GovernanceServiceContext): Promise<FeatureFlagSummary[]> {
  return listFeatureFlags(context.database)
}

export async function getExperiments(context: GovernanceServiceContext): Promise<ExperimentSummary[]> {
  return listExperiments(context.database)
}

export async function evaluateFeatureFlags(
  context: GovernanceServiceContext,
  actor: GovernanceActor,
): Promise<FeatureFlagEvaluationSummary[]> {
  const normalizedActor = toActor(actor)
  const flags = await listFeatureFlags(context.database)

  return flags.map((flag) => evaluateFlagForActor(flag, normalizedActor))
}

export async function evaluateExperiments(
  context: GovernanceServiceContext,
  actor: GovernanceActor,
): Promise<ExperimentAssignmentSummary[]> {
  const normalizedActor = toActor(actor)
  const [experiments, flags] = await Promise.all([
    listExperiments(context.database),
    listFeatureFlags(context.database),
  ])
  const flagEvaluations = new Map(
    flags.map((flag) => {
      const evaluation = evaluateFlagForActor(flag, normalizedActor)
      return [flag.id, evaluation]
    }),
  )

  const assignments: ExperimentAssignmentSummary[] = []

  for (const experiment of experiments) {
    const linkedFlagEvaluation = experiment.flag_id ? flagEvaluations.get(experiment.flag_id) : undefined
    const linkedFlagEnabled = linkedFlagEvaluation ? linkedFlagEvaluation.enabled : true

    if (experiment.status !== 'active' || !linkedFlagEnabled) {
      assignments.push({
        experiment_id: experiment.id,
        experiment_key: experiment.experiment_key,
        label: experiment.label,
        status: experiment.status,
        linked_flag_id: experiment.flag_id,
        linked_flag_enabled: linkedFlagEnabled,
        assigned_variant: null,
        bucket_percent: null,
      })
      continue
    }

    const existingAssignment = await findExperimentAssignment(context.database, experiment.id, normalizedActor.userId)
    const bucketPercent = getDeterministicBucket(normalizedActor.userId, experiment.experiment_key)
    const selectedVariant = existingAssignment
      ? experiment.variants.find((variant) => variant.id === existingAssignment.variant_id) ?? null
      : selectExperimentVariant(experiment, bucketPercent)

    if (selectedVariant && !existingAssignment) {
      await createExperimentAssignment(context.database, {
        experimentId: experiment.id,
        userId: normalizedActor.userId,
        variantId: selectedVariant.id,
      })
    }

    assignments.push({
      experiment_id: experiment.id,
      experiment_key: experiment.experiment_key,
      label: experiment.label,
      status: experiment.status,
      linked_flag_id: experiment.flag_id,
      linked_flag_enabled: linkedFlagEnabled,
      assigned_variant: selectedVariant,
      bucket_percent: bucketPercent,
    })
  }

  return assignments
}

export async function createFeatureFlag(
  context: GovernanceServiceContext,
  actorId: string,
  correlationId: string,
  payload: FeatureFlagCreatePayload,
): Promise<FeatureFlagSummary[]> {
  if (!payload.flag_key.trim() || !payload.label.trim() || !payload.description.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'flag_key, label, and description are required.')
  }

  if (payload.rollout_percent < 0 || payload.rollout_percent > 100) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'rollout_percent must be between 0 and 100.')
  }

  const id = `flag_${crypto.randomUUID()}`
  const snapshot = JSON.stringify({ status: 'draft', rollout_percent: payload.rollout_percent, allowed_roles: payload.allowed_roles })

  await context.database.transaction(async (tx) => {
    await createFeatureFlagRecord(tx, {
      id,
      flagKey: payload.flag_key.trim(),
      label: payload.label.trim(),
      description: payload.description.trim(),
      status: 'draft',
      rolloutPercent: payload.rollout_percent,
      allowedRolesJson: JSON.stringify(payload.allowed_roles),
      createdBy: actorId,
    })
    await createFeatureFlagHistory(tx, {
      id: `flag_history_${crypto.randomUUID()}`,
      featureFlagId: id,
      action: 'create',
      snapshotJson: snapshot,
      actorId,
    })
    await writeAuditLog(tx, {
      eventType: 'flags.created',
      action: 'flags.manage',
      actorId,
      resourceType: 'feature_flag',
      resourceId: id,
      summary: `Created feature flag ${payload.flag_key.trim()}.`,
      correlationId,
    })
  })

  return listFeatureFlags(context.database)
}

export async function transitionFeatureFlag(
  context: GovernanceServiceContext,
  actorId: string,
  correlationId: string,
  flagId: string,
  action: 'activate' | 'pause' | 'rollback' | 'archive',
  _payload: FeatureFlagActionPayload,
): Promise<FeatureFlagSummary[]> {
  const flag = await findFeatureFlagById(context.database, flagId)
  if (!flag) throw new HttpError(404, 'NOT_FOUND', 'Feature flag was not found.')

  const statusMap = { activate: 'active', pause: 'paused', rollback: 'rolled_back', archive: 'archived' } as const

  await context.database.transaction(async (tx) => {
    await updateFeatureFlagState(tx, { flagId, status: statusMap[action] })
    await createFeatureFlagHistory(tx, {
      id: `flag_history_${crypto.randomUUID()}`,
      featureFlagId: flagId,
      action,
      snapshotJson: JSON.stringify({ status: statusMap[action], rollout_percent: flag.rollout_percent, allowed_roles: flag.allowed_roles }),
      actorId,
    })
    await writeAuditLog(tx, {
      eventType: `flags.${action}`,
      action: 'flags.manage',
      actorId,
      resourceType: 'feature_flag',
      resourceId: flagId,
      summary: `${action}d feature flag ${flag.flag_key}.`,
      correlationId,
    })
  })

  return listFeatureFlags(context.database)
}

export async function createExperiment(
  context: GovernanceServiceContext,
  actorId: string,
  correlationId: string,
  payload: ExperimentCreatePayload,
): Promise<ExperimentSummary[]> {
  if (!payload.experiment_key.trim() || !payload.label.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'experiment_key and label are required.')
  }

  if (payload.variants.length < 2) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'At least two experiment variants are required.')
  }

  const variants = payload.variants.map((variant) => ({
    key: variant.key.trim(),
    label: variant.label.trim(),
    allocationPercent: Number(variant.allocation_percent),
  }))

  if (variants.some((variant) => !variant.key || !variant.label)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Each experiment variant requires a key and label.')
  }

  const allocationTotal = variants.reduce((sum, variant) => sum + variant.allocationPercent, 0)
  if (allocationTotal !== 100 || variants.some((variant) => variant.allocationPercent < 0 || variant.allocationPercent > 100)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Experiment variant allocation_percent values must total 100 and stay between 0 and 100.')
  }

  if (payload.flag_id) {
    const flag = await findFeatureFlagById(context.database, payload.flag_id)
    if (!flag) {
      throw new HttpError(404, 'NOT_FOUND', 'Associated feature flag was not found.')
    }
  }

  const experimentId = `experiment_${crypto.randomUUID()}`

  await context.database.transaction(async (tx) => {
    await createExperimentRecord(tx, {
      id: experimentId,
      experimentKey: payload.experiment_key.trim(),
      label: payload.label.trim(),
      status: 'active',
      flagId: payload.flag_id?.trim() || null,
      createdBy: actorId,
    })
    await createExperimentVariants(
      tx,
      variants.map((variant) => ({
        id: `variant_${crypto.randomUUID()}`,
        experimentId,
        key: variant.key,
        label: variant.label,
        allocationPercent: variant.allocationPercent,
      })),
    )
    await writeAuditLog(tx, {
      eventType: 'experiments.created',
      action: 'flags.manage',
      actorId,
      resourceType: 'experiment',
      resourceId: experimentId,
      summary: `Created experiment ${payload.experiment_key.trim()}.`,
      correlationId,
      metadata: { variant_count: variants.length, linked_flag_id: payload.flag_id ?? null },
    })
  })

  return listExperiments(context.database)
}

export async function generateMonitoringRollup(
  context: GovernanceServiceContext,
  actorId: string,
  correlationId: string,
): Promise<MonitoringRollupSummary[]> {
  const end = now(context)
  const start = new Date(end.getTime() - 60 * 60 * 1000)
  const metrics = await getRequestMetricsWindow(context.database, toDb(start), toDb(end))
  const requestCount = metrics.length
  const errorCount = metrics.filter((entry) => Number(entry.status_code) >= 400).length
  const p95Index = requestCount === 0 ? 0 : Math.max(Math.ceil(requestCount * 0.95) - 1, 0)
  const p95LatencyMs = requestCount === 0 ? 0 : Number(metrics[p95Index]?.duration_ms ?? 0)
  const errorRatePercent = requestCount === 0 ? 0 : Number(((errorCount / requestCount) * 100).toFixed(2))
  const contextSamples = buildMonitoringContextSamples(metrics)

  await context.database.transaction(async (tx) => {
    await createMonitoringRollupRecord(tx, {
      id: `rollup_${crypto.randomUUID()}`,
      windowStartAt: toDb(start),
      windowEndAt: toDb(end),
      requestCount,
      errorCount,
      errorRatePercent,
      p95LatencyMs,
      contextSamplesJson: JSON.stringify(contextSamples),
      createdBy: actorId,
    })
    await writeAuditLog(tx, {
      eventType: 'monitoring.rollup.created',
      action: 'monitoring.read',
      actorId,
      resourceType: 'monitoring_rollup',
      resourceId: 'latest',
      summary: 'Created monitoring rollup from request metrics.',
      correlationId,
      metadata: { request_count: requestCount, error_count: errorCount, p95_latency_ms: p95LatencyMs, context_sample_count: contextSamples.length },
    })
  })

  return listMonitoringRollups(context.database)
}

export async function getMonitoringRollups(context: GovernanceServiceContext): Promise<MonitoringRollupSummary[]> {
  return listMonitoringRollups(context.database)
}

export async function getEnvironmentMappingProfiles(context: GovernanceServiceContext): Promise<EnvironmentMappingProfileSummary[]> {
  return listEnvironmentMappingProfiles(context.database)
}

export async function createEnvironmentMappingProfile(
  context: GovernanceServiceContext,
  actorId: string,
  correlationId: string,
  payload: EnvironmentMappingProfileCreatePayload,
): Promise<EnvironmentMappingProfileSummary[]> {
  if (!payload.name.trim() || !payload.source_timezone.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'name and source_timezone are required.')
  }

  assertValidTimeZone(payload.source_timezone.trim())

  const requiredFields: EnvironmentFieldKey[] = ['warehouse_name', 'recorded_at', 'temperature', 'humidity_pct', 'wind_speed', 'precipitation']
  for (const field of requiredFields) {
    if (!payload.field_mapping[field]?.trim()) {
      throw new HttpError(422, 'VALIDATION_ERROR', `field_mapping.${field} is required.`)
    }
  }

  await context.database.transaction(async (tx) => {
    await createEnvironmentMappingProfileRecord(tx, {
      id: `mapping_profile_${crypto.randomUUID()}`,
      name: payload.name.trim(),
      sourceTimezone: payload.source_timezone.trim(),
      temperatureUnit: payload.temperature_unit,
      windSpeedUnit: payload.wind_speed_unit,
      precipitationUnit: payload.precipitation_unit,
      missingValueStrategy: payload.missing_value_strategy,
      fieldMappingJson: JSON.stringify(payload.field_mapping),
      createdBy: actorId,
    })
    await writeAuditLog(tx, {
      eventType: 'data_cleansing.mapping_profile.created',
      action: 'data_cleansing.manage',
      actorId,
      resourceType: 'environment_mapping_profile',
      resourceId: payload.name.trim(),
      summary: `Created mapping profile ${payload.name.trim()}.`,
      correlationId,
    })
  })

  return listEnvironmentMappingProfiles(context.database)
}

function getMappedValue(row: Record<string, string | number | null>, fieldKey: EnvironmentFieldKey, profile: EnvironmentMappingProfileSummary) {
  const sourceKey = profile.field_mapping[fieldKey]
  return row[sourceKey] ?? null
}

function getNumericValue(value: string | number | null): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }

  return null
}

function getStringValue(value: string | number | null): string | null {
  if (typeof value === 'string' && value.trim()) {
    return value.trim()
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value)
  }

  return null
}

function convertTemperatureToCelsius(value: number | null, unit: EnvironmentMappingProfileSummary['temperature_unit']) {
  if (value == null) return null
  if (unit === 'f') return Number((((value - 32) * 5) / 9).toFixed(2))
  return Number(value.toFixed(2))
}

function convertWindSpeedToMps(value: number | null, unit: EnvironmentMappingProfileSummary['wind_speed_unit']) {
  if (value == null) return null
  if (unit === 'mph') return Number((value * 0.44704).toFixed(2))
  if (unit === 'kph') return Number((value / 3.6).toFixed(2))
  return Number(value.toFixed(2))
}

function convertPrecipitationToMm(value: number | null, unit: EnvironmentMappingProfileSummary['precipitation_unit']) {
  if (value == null) return null
  if (unit === 'in') return Number((value * 25.4).toFixed(2))
  return Number(value.toFixed(2))
}

function parseTimestampParts(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?$/)
  if (!match) return null

  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
    second: Number(match[6] ?? '0'),
  }
}

function getTimeZoneOffsetMs(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  const parts = formatter.formatToParts(date)
  const byType = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]))
  const asUtc = Date.UTC(
    Number(byType.year),
    Number(byType.month) - 1,
    Number(byType.day),
    Number(byType.hour),
    Number(byType.minute),
    Number(byType.second),
  )

  return asUtc - date.getTime()
}

function toUtcTimestamp(rawValue: string | null, timeZone: string): string | null {
  if (!rawValue) return null

  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(rawValue)) {
    const direct = new Date(rawValue)
    return Number.isNaN(direct.getTime()) ? null : direct.toISOString()
  }

  const parts = parseTimestampParts(rawValue)
  if (!parts) return null

  const utcGuess = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second))
  const offsetMs = getTimeZoneOffsetMs(utcGuess, timeZone)
  return new Date(utcGuess.getTime() - offsetMs).toISOString()
}

function addDetail(details: DataQualityDetail[], detail: DataQualityDetail) {
  details.push(detail)
}

function finalizeQualityTags(details: DataQualityDetail[]) {
  return Array.from(new Set(details.map((detail) => detail.code)))
}

function applyMissingValueStrategy(
  strategy: MissingValueStrategy,
  field: EnvironmentFieldKey,
  value: number | null,
  details: DataQualityDetail[],
) {
  if (value != null) {
    return value
  }

  if (field === 'precipitation' && strategy === 'fill_zero_precipitation') {
    addDetail(details, {
      code: 'missing_filled',
      severity: 'warning',
      field,
      message: 'Missing precipitation value was filled with 0 mm using the selected strategy.',
    })
    return 0
  }

  addDetail(details, {
    code: 'missing_required',
    severity: field === 'wind_speed' || field === 'precipitation' ? 'warning' : 'error',
    field,
    message: `Missing value for ${field.replace('_', ' ')}.`,
  })
  return null
}

function flagRangeIssues(details: DataQualityDetail[], field: EnvironmentFieldKey, value: number | null, min: number, max: number) {
  if (value == null) {
    return
  }

  if (value < min || value > max) {
    addDetail(details, {
      code: 'out_of_range',
      severity: 'error',
      field,
      message: `${field.replace('_', ' ')} value ${value} is outside the supported range ${min} to ${max}.`,
    })
  }
}

export async function runDataCleansing(
  context: GovernanceServiceContext,
  actorId: string,
  correlationId: string,
  payload: EnvironmentImportPayload,
): Promise<{ runs: DataCleansingRunSummary[]; records: EnvironmentRecordSummary[] }> {
  if (!payload.label.trim() || !payload.mapping_profile_id.trim() || payload.rows.length === 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'label, mapping_profile_id, and at least one row are required.')
  }

  const mappingProfile = await findEnvironmentMappingProfileById(context.database, payload.mapping_profile_id)
  if (!mappingProfile) {
    throw new HttpError(404, 'NOT_FOUND', 'Mapping profile was not found.')
  }

  const sourceTimezone = (payload.source_timezone?.trim() || mappingProfile.source_timezone).trim()
  assertValidTimeZone(sourceTimezone)

  const runId = `cleanse_${crypto.randomUUID()}`
  let validCount = 0
  let invalidCount = 0
  const records = payload.rows.map((row) => {
    const details: DataQualityDetail[] = [
      {
        code: 'mapping_applied',
        severity: 'info',
        field: 'warehouse_name',
        message: `Applied mapping profile ${mappingProfile.name}.`,
      },
      {
        code: 'timezone_aligned',
        severity: 'info',
        field: 'recorded_at_utc',
        message: `Aligned timestamps using source timezone ${sourceTimezone}.`,
      },
    ]

    const warehouseName = getStringValue(getMappedValue(row, 'warehouse_name', mappingProfile))
    const sourceRecordedAt = getStringValue(getMappedValue(row, 'recorded_at', mappingProfile))
    const recordedAtIso = toUtcTimestamp(sourceRecordedAt, sourceTimezone)
    const temperature = getNumericValue(getMappedValue(row, 'temperature', mappingProfile))
    const humidity = getNumericValue(getMappedValue(row, 'humidity_pct', mappingProfile))
    const windSpeed = getNumericValue(getMappedValue(row, 'wind_speed', mappingProfile))
    const precipitation = getNumericValue(getMappedValue(row, 'precipitation', mappingProfile))

    let temperatureC = applyMissingValueStrategy(mappingProfile.missing_value_strategy, 'temperature', temperature, details)
    let humidityPct = applyMissingValueStrategy(mappingProfile.missing_value_strategy, 'humidity_pct', humidity, details)
    let windSpeedMps = applyMissingValueStrategy(mappingProfile.missing_value_strategy, 'wind_speed', windSpeed, details)
    let precipitationMm = applyMissingValueStrategy(mappingProfile.missing_value_strategy, 'precipitation', precipitation, details)

    const unitsConverted = mappingProfile.temperature_unit !== 'c' || mappingProfile.wind_speed_unit !== 'mps' || mappingProfile.precipitation_unit !== 'mm'
    if (unitsConverted) {
      addDetail(details, {
        code: 'unit_converted',
        severity: 'info',
        field: 'temperature',
        message: 'Converted source units to canonical Celsius, meters per second, and millimeters.',
      })
    }

    temperatureC = convertTemperatureToCelsius(temperatureC, mappingProfile.temperature_unit)
    windSpeedMps = convertWindSpeedToMps(windSpeedMps, mappingProfile.wind_speed_unit)
    precipitationMm = convertPrecipitationToMm(precipitationMm, mappingProfile.precipitation_unit)
    humidityPct = humidityPct == null ? null : Number(humidityPct.toFixed(2))

    if (!warehouseName) {
      addDetail(details, {
        code: 'missing_required',
        severity: 'error',
        field: 'warehouse_name',
        message: 'Missing warehouse name.',
      })
    }

    if (!sourceRecordedAt || !recordedAtIso) {
      addDetail(details, {
        code: 'missing_required',
        severity: 'error',
        field: 'recorded_at',
        message: 'Missing or invalid recorded_at timestamp.',
      })
    }

    flagRangeIssues(details, 'temperature', temperatureC, -20, 60)
    flagRangeIssues(details, 'humidity_pct', humidityPct, 0, 100)
    flagRangeIssues(details, 'wind_speed', windSpeedMps, 0, 60)
    flagRangeIssues(details, 'precipitation', precipitationMm, 0, 500)

    const status = details.some((detail) => detail.severity === 'error') ? 'invalid' : 'valid'
    if (status === 'valid') validCount += 1
    else invalidCount += 1

    const qualityTags = finalizeQualityTags(details)
    return {
      runId,
      warehouseName: warehouseName ?? 'Unknown warehouse',
      sourceRecordedAt,
      recordedAt: toDbFromIso(recordedAtIso ?? undefined) ?? toDb(now(context)),
      temperatureC,
      humidityPct,
      windSpeedMps,
      precipitationMm,
      qualityTag: qualityTags[0] ?? (status === 'valid' ? 'mapping_applied' : 'missing_required'),
      qualityTagsJson: JSON.stringify(qualityTags),
      rowStatus: status,
      detail: details.find((detail) => detail.severity === 'error')?.message ?? details.find((detail) => detail.severity === 'warning')?.message ?? null,
      qualityDetailsJson: JSON.stringify(details),
    }
  })

  await context.database.transaction(async (tx) => {
    await createDataCleansingRun(tx, {
      id: runId,
      label: payload.label.trim(),
      mappingProfileId: mappingProfile.id,
      sourceTimezone,
      status: invalidCount > 0 ? 'completed_with_errors' : 'completed',
      rowCount: payload.rows.length,
      validCount,
      invalidCount,
      createdBy: actorId,
    })
    await createEnvironmentRecords(tx, records)
    await writeAuditLog(tx, {
      eventType: 'data_cleansing.completed',
      action: 'data_cleansing.manage',
      actorId,
      resourceType: 'data_cleansing_run',
      resourceId: runId,
      summary: `Completed data cleansing run ${payload.label.trim()}.`,
      correlationId,
      metadata: { row_count: payload.rows.length, valid_count: validCount, invalid_count: invalidCount },
    })
  })

  return {
    runs: await listDataCleansingRuns(context.database),
    records: await listEnvironmentRecords(context.database),
  }
}

export async function getDataCleansing(context: GovernanceServiceContext): Promise<{ runs: DataCleansingRunSummary[]; records: EnvironmentRecordSummary[] }> {
  return { runs: await listDataCleansingRuns(context.database), records: await listEnvironmentRecords(context.database) }
}

export function getSystemReadiness(): SystemReadinessSummary {
  return buildSystemReadiness()
}
