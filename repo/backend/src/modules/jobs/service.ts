import type { AppConfig } from '../../config.js'
import type { DatabaseClient } from '../../db/client.js'
import { logger } from '../../lib/logger.js'
import { writeAuditLog, writeJobRunLog } from '../audit/service.js'
import { findJobRunByWindow } from '../governance/repository.js'
import { runInventorySnapshot } from '../inventory/service.js'
import { triggerBillingRun } from '../billing/service.js'

export interface JobsServiceContext {
  config: AppConfig
  database: DatabaseClient
  now?: () => Date
}

function currentDate(context: JobsServiceContext): Date {
  return context.now ? context.now() : new Date()
}

function getLocalParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]))
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  }
}

function nowIso(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ')
}

async function runTrackedJob<T>(
  context: JobsServiceContext,
  input: {
    jobName: string
    windowKey: string
    triggerMode: 'scheduled' | 'manual_override'
    correlationId: string
    run: () => Promise<{ result: T; recordsProcessed: number; recordsFailed?: number; details?: Record<string, unknown> }>
  },
): Promise<T | null> {
  const existingRun = await findJobRunByWindow(context.database, input.jobName, input.windowKey)

  if (input.triggerMode === 'scheduled' && existingRun) {
    logger.job('Skipping scheduled job because the window is already tracked.', {
      job_name: input.jobName,
      window_key: input.windowKey,
      existing_status: existingRun.status,
      trigger_mode: input.triggerMode,
      correlation_id: input.correlationId,
      outcome: 'skipped',
    })
    return null
  }

  await writeJobRunLog(context.database, {
    jobName: input.jobName,
    windowKey: input.windowKey,
    status: 'running',
    triggerMode: input.triggerMode,
    correlationId: input.correlationId,
  })

  try {
    const output = await input.run()
    await writeJobRunLog(context.database, {
      jobName: input.jobName,
      windowKey: input.windowKey,
      status: output.recordsFailed && output.recordsFailed > 0 ? 'completed_with_errors' : 'completed',
      triggerMode: input.triggerMode,
      correlationId: input.correlationId,
      recordsProcessed: output.recordsProcessed,
      recordsFailed: output.recordsFailed ?? 0,
      details: output.details,
      finishedAt: nowIso(),
    })
    return output.result
  } catch (error) {
    await writeJobRunLog(context.database, {
      jobName: input.jobName,
      windowKey: input.windowKey,
      status: 'failed',
      triggerMode: input.triggerMode,
      correlationId: input.correlationId,
      errorCode: error instanceof Error ? error.name : 'UNKNOWN',
      finishedAt: nowIso(),
    })
    throw error
  }
}

export async function runInventorySnapshotOverride(context: JobsServiceContext, actorId: string): Promise<Awaited<ReturnType<typeof runInventorySnapshot>>> {
  const windowKey = `manual-${Date.now()}`
  const result = await runTrackedJob(context, {
    jobName: 'inventory_snapshot',
    windowKey,
    triggerMode: 'manual_override',
    correlationId: `job_inventory_snapshot_${windowKey}`,
    run: async () => {
      const result = await runInventorySnapshot({ database: context.database }, actorId, `job_inventory_snapshot_${windowKey}`)
      return { result, recordsProcessed: Number(result.line_count), details: { snapshot_id: result.id } }
    },
  })

  if (!result) {
    throw new Error('Inventory snapshot override was unexpectedly skipped.')
  }

  return result
}

export async function runBillingOverride(
  context: JobsServiceContext,
  actorId: string,
  runType: 'monthly' | 'penalty',
): Promise<Awaited<ReturnType<typeof triggerBillingRun>>> {
  const windowKey = `manual-${runType}-${Date.now()}`
  const result = await runTrackedJob(context, {
    jobName: `billing_${runType}`,
    windowKey,
    triggerMode: 'manual_override',
    correlationId: `job_billing_${runType}_${windowKey}`,
    run: async () => {
      const result = await triggerBillingRun({ database: context.database }, actorId, `job_billing_${runType}_${windowKey}`, { run_type: runType })
      const latest = result[0]
      return {
        result,
        recordsProcessed: latest?.generated_bill_count ?? 0,
        details: latest ? { run_id: latest.id } : undefined,
      }
    },
  })

  if (!result) {
    throw new Error('Billing override was unexpectedly skipped.')
  }

  return result
}

export async function runDueScheduledJobs(context: JobsServiceContext): Promise<void> {
  const now = currentDate(context)
  const local = getLocalParts(now, context.config.scheduler.businessTimezone)
  const systemActor = 'user_bootstrap_admin'

  if (local.hour >= 2) {
    const windowKey = `${local.year}-${String(local.month).padStart(2, '0')}-${String(local.day).padStart(2, '0')}`
    await runTrackedJob(context, {
      jobName: 'inventory_snapshot',
      windowKey,
      triggerMode: 'scheduled',
      correlationId: `job_inventory_snapshot_${windowKey}`,
      run: async () => {
        const result = await runInventorySnapshot({ database: context.database }, systemActor, `job_inventory_snapshot_${windowKey}`)
        await writeAuditLog(context.database, {
          eventType: 'inventory.snapshot.completed',
          action: 'inventory.snapshot.schedule',
          actorId: systemActor,
          resourceType: 'inventory_snapshot',
          resourceId: result.id,
          summary: 'Completed scheduled inventory snapshot.',
          correlationId: `job_inventory_snapshot_${windowKey}`,
        })
        return { result, recordsProcessed: Number(result.line_count), details: { snapshot_id: result.id } }
      },
    }).catch(() => undefined)
  }

  if (local.day === 1 && (local.hour > 0 || (local.hour === 0 && local.minute >= 5))) {
    const windowKey = `${local.year}-${String(local.month).padStart(2, '0')}`
    await runTrackedJob(context, {
      jobName: 'billing_monthly',
      windowKey,
      triggerMode: 'scheduled',
      correlationId: `job_billing_monthly_${windowKey}`,
      run: async () => {
        const result = await triggerBillingRun({ database: context.database }, systemActor, `job_billing_monthly_${windowKey}`, { run_type: 'monthly' })
        const latest = result[0]
        return { result, recordsProcessed: latest?.generated_bill_count ?? 0, details: latest ? { run_id: latest.id } : undefined }
      },
    }).catch(() => undefined)
  }

  if (local.hour > 0 || (local.hour === 0 && local.minute >= 15)) {
    const windowKey = `${local.year}-${String(local.month).padStart(2, '0')}-${String(local.day).padStart(2, '0')}`
    await runTrackedJob(context, {
      jobName: 'billing_penalty',
      windowKey,
      triggerMode: 'scheduled',
      correlationId: `job_billing_penalty_${windowKey}`,
      run: async () => {
        const result = await triggerBillingRun({ database: context.database }, systemActor, `job_billing_penalty_${windowKey}`, { run_type: 'penalty' })
        const latest = result[0]
        return { result, recordsProcessed: latest?.generated_bill_count ?? 0, details: latest ? { run_id: latest.id } : undefined }
      },
    }).catch(() => undefined)
  }
}
