import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import AuditMonitoringPanel from './AuditMonitoringPanel.vue'

describe('AuditMonitoringPanel', () => {
  it('renders privacy-access and worker job history surfaces', () => {
    const wrapper = mount(AuditMonitoringPanel, {
      props: {
        auditLogs: [
          {
            id: 'audit_1',
            event_type: 'inventory.snapshot.completed',
            action: 'inventory.snapshot.create',
            actor_id: 'user_1',
            resource_type: 'inventory_snapshot',
            resource_id: 'snapshot_1',
            summary: 'Created inventory snapshot.',
            correlation_id: 'corr_1',
            created_at: '2026-04-01T02:00:00Z',
          },
        ],
        canGenerateMonitoring: true,
        errorMessage: '',
        isSubmitting: false,
        monitoringRollups: [
          {
            id: 'rollup_1',
            window_start_at: '2026-04-01T01:00:00Z',
            window_end_at: '2026-04-01T02:00:00Z',
            request_count: 42,
            error_count: 1,
            error_rate_percent: 2.38,
            p95_latency_ms: 220,
            context_samples: [
              {
                correlation_id: 'corr_1',
                actor_id: 'user_1',
                session_id: 'sess_1',
                method: 'POST',
                path: '/api/v1/inventory/snapshots/run',
                status_code: 201,
                created_at: '2026-04-01T02:00:00Z',
              },
            ],
            created_at: '2026-04-01T02:05:00Z',
          },
        ],
        privacyAccessLogs: [
          {
            id: 1,
            actor_id: 'user_1',
            resource_type: 'customer_contact',
            resource_id: 'customer_1',
            field_group: 'customer_contact',
            reason: 'Delivery confirmation',
            correlation_id: 'corr_2',
            created_at: '2026-04-01T02:10:00Z',
          },
        ],
        readiness: {
          backup_script_path: 'scripts/backup-db.sh',
          restore_script_path: 'scripts/restore-db.sh',
          release_checklist_path: '',
          security_review_path: '',
          backup_restore_ready: true,
          release_checklist_ready: false,
          regression_commands: ['pnpm test'],
        },
        scheduledJobStatus: {
          inventory_snapshot_next_at: '2026-04-02T02:00:00Z',
          monthly_billing_next_at: '2026-05-01T00:05:00Z',
          penalty_evaluation_next_at: '2026-04-02T00:15:00Z',
          timezone: 'UTC',
          recent_runs: [
            {
              id: 1,
              job_name: 'inventory_snapshot',
              status: 'completed',
              window_key: '2026-04-01',
              trigger_mode: 'scheduled',
              records_processed: 12,
              records_failed: 0,
              error_code: null,
              started_at: '2026-04-01T02:00:00Z',
              finished_at: '2026-04-01T02:00:05Z',
            },
          ],
        },
      },
    })

    expect(wrapper.text()).toContain('Protected contact reveals')
    expect(wrapper.text()).toContain('Delivery confirmation')
    expect(wrapper.text()).toContain('inventory snapshot · completed')
  })

  it('hides monitoring generation when the user is audit-only', () => {
    const wrapper = mount(AuditMonitoringPanel, {
      props: {
        auditLogs: [],
        canGenerateMonitoring: false,
        errorMessage: '',
        isSubmitting: false,
        monitoringRollups: [],
        privacyAccessLogs: [],
        readiness: null,
        scheduledJobStatus: null,
      },
    })

    expect(wrapper.text()).toContain('can review governance history but cannot generate monitoring rollups')
    expect(wrapper.text()).not.toContain('Generate monitoring rollup')
  })
})
