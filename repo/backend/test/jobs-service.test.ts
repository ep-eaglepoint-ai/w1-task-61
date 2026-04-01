import { beforeEach, describe, expect, it, vi } from 'vitest'

const auditMocks = vi.hoisted(() => ({
  writeAuditLog: vi.fn(),
  writeJobRunLog: vi.fn(),
}))

const governanceMocks = vi.hoisted(() => ({
  findJobRunByWindow: vi.fn(),
}))

const inventoryMocks = vi.hoisted(() => ({
  runInventorySnapshot: vi.fn(),
}))

const billingMocks = vi.hoisted(() => ({
  triggerBillingRun: vi.fn(),
}))

vi.mock('../src/modules/audit/service.js', () => auditMocks)
vi.mock('../src/modules/governance/repository.js', () => governanceMocks)
vi.mock('../src/modules/inventory/service.js', () => inventoryMocks)
vi.mock('../src/modules/billing/service.js', () => billingMocks)

import { runDueScheduledJobs } from '../src/modules/jobs/service.js'

describe('worker scheduling and job tracking', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    inventoryMocks.runInventorySnapshot.mockResolvedValue({ id: 'snapshot_1', line_count: 12 })
    billingMocks.triggerBillingRun.mockResolvedValue([
      {
        id: 'run_1',
        generated_bill_count: 4,
      },
    ])
  })

  it('skips a scheduled window that is already tracked', async () => {
    governanceMocks.findJobRunByWindow.mockResolvedValue({
      id: 1,
      job_name: 'inventory_snapshot',
      status: 'completed',
      window_key: '2026-05-01',
      trigger_mode: 'scheduled',
      records_processed: 12,
      records_failed: 0,
      error_code: null,
      started_at: '2026-05-01 02:00:00',
      finished_at: '2026-05-01 02:00:02',
    })

    await runDueScheduledJobs({
      config: {
        scheduler: {
          businessTimezone: 'UTC',
          pollIntervalMs: 60_000,
        },
      } as never,
      database: {} as never,
      now: () => new Date('2026-05-01T02:30:00Z'),
    })

    expect(inventoryMocks.runInventorySnapshot).not.toHaveBeenCalled()
  })

  it('runs due inventory, monthly billing, and penalty jobs once per open window', async () => {
    governanceMocks.findJobRunByWindow.mockResolvedValue(null)

    await runDueScheduledJobs({
      config: {
        scheduler: {
          businessTimezone: 'UTC',
          pollIntervalMs: 60_000,
        },
      } as never,
      database: {} as never,
      now: () => new Date('2026-05-01T02:15:00Z'),
    })

    expect(inventoryMocks.runInventorySnapshot).toHaveBeenCalledTimes(1)
    expect(billingMocks.triggerBillingRun).toHaveBeenCalledTimes(2)
    expect(billingMocks.triggerBillingRun).toHaveBeenNthCalledWith(
      1,
      { database: {} },
      'user_bootstrap_admin',
      'job_billing_monthly_2026-05',
      { run_type: 'monthly' },
    )
    expect(billingMocks.triggerBillingRun).toHaveBeenNthCalledWith(
      2,
      { database: {} },
      'user_bootstrap_admin',
      'job_billing_penalty_2026-05-01',
      { run_type: 'penalty' },
    )
    expect(auditMocks.writeJobRunLog).toHaveBeenCalled()
  })
})
