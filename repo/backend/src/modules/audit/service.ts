import type { DatabaseExecutor } from '../../db/client.js'

import { logger } from '../../lib/logger.js'

export async function writeAuditLog(
  database: DatabaseExecutor,
  input: {
    eventType: string
    action: string
    actorId: string | null
    resourceType: string
    resourceId: string | null
    summary: string
    correlationId: string
    metadata?: Record<string, unknown>
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO audit_logs (
      event_type,
      action,
      actor_id,
      resource_type,
      resource_id,
      summary,
      correlation_id,
      metadata_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.eventType,
      input.action,
      input.actorId,
      input.resourceType,
      input.resourceId,
      input.summary,
      input.correlationId,
      input.metadata ? JSON.stringify(input.metadata) : null,
    ],
  )

  logger.audit('Audit event persisted.', {
    event_type: input.eventType,
    action: input.action,
    actor_id: input.actorId,
    resource_type: input.resourceType,
    resource_id: input.resourceId,
    correlation_id: input.correlationId,
    metadata: input.metadata,
    outcome: 'persisted',
  })
}

export async function writePrivacyAccessLog(
  database: DatabaseExecutor,
  input: {
    actorId: string | null
    resourceType: string
    resourceId: string
    fieldGroup: string
    reason: string
    correlationId: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO privacy_access_logs (
      actor_id,
      resource_type,
      resource_id,
      field_group,
      reason,
      correlation_id
    ) VALUES (?, ?, ?, ?, ?, ?)`,
    [input.actorId, input.resourceType, input.resourceId, input.fieldGroup, input.reason, input.correlationId],
  )

  logger.privacy('Privacy access event persisted.', {
    action: 'privacy.protected_read',
    actor_id: input.actorId,
    resource_type: input.resourceType,
    resource_id: input.resourceId,
    field_group: input.fieldGroup,
    reason: input.reason,
    correlation_id: input.correlationId,
    outcome: 'persisted',
  })
}

export async function writeJobRunLog(
  database: DatabaseExecutor,
  input: {
    jobName: string
    windowKey: string
    status: 'pending' | 'running' | 'completed' | 'completed_with_errors' | 'failed'
    triggerMode: 'scheduled' | 'manual_override'
    recordsProcessed?: number
    recordsFailed?: number
    errorCode?: string | null
    correlationId?: string | null
    details?: Record<string, unknown>
    finishedAt?: string | null
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO job_run_logs (
      job_name,
      window_key,
      status,
      trigger_mode,
      records_processed,
      records_failed,
      error_code,
      correlation_id,
      details_json,
      finished_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      status = VALUES(status),
      records_processed = VALUES(records_processed),
      records_failed = VALUES(records_failed),
      error_code = VALUES(error_code),
      correlation_id = VALUES(correlation_id),
      details_json = VALUES(details_json),
      finished_at = VALUES(finished_at)`,
    [
      input.jobName,
      input.windowKey,
      input.status,
      input.triggerMode,
      input.recordsProcessed ?? 0,
      input.recordsFailed ?? 0,
      input.errorCode ?? null,
      input.correlationId ?? null,
      input.details ? JSON.stringify(input.details) : null,
      input.finishedAt ?? null,
    ],
  )

  logger.job('Job run event persisted.', {
    job_name: input.jobName,
    window_key: input.windowKey,
    trigger_mode: input.triggerMode,
    status: input.status,
    records_processed: input.recordsProcessed ?? 0,
    records_failed: input.recordsFailed ?? 0,
    error_code: input.errorCode ?? null,
    correlation_id: input.correlationId ?? null,
    details: input.details,
    outcome: 'persisted',
  })
}
