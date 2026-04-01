<script setup lang="ts">
import type {
  AuditLogSummary,
  MonitoringRollupSummary,
  PrivacyAccessLogSummary,
  ScheduledJobStatusSummary,
  SystemReadinessSummary,
} from '@leaseops/shared'
import { computed, reactive, watch } from 'vue'

import Button from '@/components/ui/Button.vue'
import Card from '@/components/ui/Card.vue'
import PaginationControls from '@/components/ui/PaginationControls.vue'

const props = defineProps<{
  auditLogs: AuditLogSummary[]
  canGenerateMonitoring: boolean
  errorMessage: string
  isSubmitting: boolean
  monitoringRollups: MonitoringRollupSummary[]
  privacyAccessLogs: PrivacyAccessLogSummary[]
  readiness: SystemReadinessSummary | null
  scheduledJobStatus: ScheduledJobStatusSummary | null
}>()

const emit = defineEmits<{
  generateMonitoring: []
}>()

const auditFilters = reactive({ action: 'all', page: 1, search: '' })
const filteredAuditLogs = computed(() => props.auditLogs.filter((log) => (auditFilters.action === 'all' || log.action === auditFilters.action)
  && `${log.event_type} ${log.summary} ${log.correlation_id}`.toLowerCase().includes(auditFilters.search.toLowerCase())))
const auditPageSize = 6
const auditTotalPages = computed(() => Math.max(1, Math.ceil(filteredAuditLogs.value.length / auditPageSize)))
const visibleAuditLogs = computed(() => filteredAuditLogs.value.slice((auditFilters.page - 1) * auditPageSize, auditFilters.page * auditPageSize))
const continuityControls = computed(() => {
  if (!props.readiness || Array.isArray(props.readiness)) {
    return []
  }

  const regressionCommandCount = Array.isArray(props.readiness.regression_commands)
    ? props.readiness.regression_commands.length
    : 0

  return [
    {
      label: 'Backup and restore procedure',
      state: props.readiness.backup_restore_ready ? 'Ready' : 'Needs attention',
    },
    {
      label: 'Operations checklist',
      state: props.readiness.release_checklist_ready ? 'Ready' : 'Needs attention',
    },
    {
      label: 'Regression command set',
      state: `${regressionCommandCount} command(s) defined`,
    },
  ]
})

watch(() => [auditFilters.action, auditFilters.search, props.auditLogs.length], () => {
  auditFilters.page = 1
})
</script>

<template>
  <section class="grid gap-5 xl:grid-cols-[1fr_1fr]">
    <Card class="p-6 md:p-7">
      <div class="space-y-4">
        <div class="flex items-end justify-between gap-3">
          <div>
            <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Audit explorer</p>
            <h3 class="mt-2 text-2xl">Recent audit activity</h3>
          </div>
          <Button v-if="canGenerateMonitoring" :disabled="isSubmitting" variant="secondary" @click="emit('generateMonitoring')">Generate monitoring rollup</Button>
        </div>
        <div class="grid gap-3 md:grid-cols-[1fr_0.7fr]">
          <input v-model="auditFilters.search" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4" name="audit-filter-search" placeholder="Search event type or summary" type="text" />
          <select v-model="auditFilters.action" class="h-11 rounded-2xl border border-[color:var(--outline)] bg-white px-4" name="audit-filter-action">
            <option value="all">All actions</option>
            <option value="flags.manage">Flags</option>
            <option value="billing.bill.create">Bill creation</option>
            <option value="inventory.move">Inventory moves</option>
            <option value="payment.post">Payments</option>
          </select>
        </div>
        <p v-if="!canGenerateMonitoring" class="rounded-[22px] border border-dashed border-[color:var(--outline)] bg-[rgba(243,235,222,0.24)] px-4 py-4 text-sm text-[color:var(--foreground-soft)]">
          Your account can review governance history but cannot generate monitoring rollups.
        </p>
        <PaginationControls :page="auditFilters.page" :total-items="filteredAuditLogs.length" :total-pages="auditTotalPages" @next="auditFilters.page = Math.min(auditFilters.page + 1, auditTotalPages)" @previous="auditFilters.page = Math.max(auditFilters.page - 1, 1)" />
        <div class="max-h-[320px] space-y-2 overflow-y-auto pr-1">
          <article v-for="log in visibleAuditLogs" :key="log.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-3 py-2 text-sm text-[color:var(--foreground-soft)]">
            <p class="font-semibold text-[color:var(--foreground)]">{{ log.event_type }}</p>
            <p class="mt-1">{{ log.summary }}</p>
            <p class="mt-1 text-xs text-[color:var(--foreground-muted)]">{{ new Date(log.created_at).toLocaleString() }} · {{ log.correlation_id }}</p>
          </article>
        </div>
        <div class="rounded-[18px] border border-[color:var(--outline)] bg-[rgba(231,226,249,0.2)] p-4">
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Protected contact reveals</p>
          <div v-if="privacyAccessLogs.length" class="mt-3 max-h-[180px] space-y-2 overflow-y-auto pr-1">
            <article v-for="log in privacyAccessLogs" :key="log.id" class="rounded-[16px] border border-[color:var(--outline)] bg-white/82 px-3 py-2 text-sm text-[color:var(--foreground-soft)]">
              <p class="font-semibold text-[color:var(--foreground)]">{{ log.field_group.replaceAll('_', ' ') }}</p>
              <p class="mt-1">Reason: {{ log.reason }}</p>
              <p class="mt-1 text-xs text-[color:var(--foreground-muted)]">{{ new Date(log.created_at).toLocaleString() }} · {{ log.actor_id ?? 'system' }}</p>
            </article>
          </div>
          <p v-else class="mt-3 text-sm text-[color:var(--foreground-soft)]">No protected-field reveals have been logged recently.</p>
        </div>
        <p v-if="errorMessage" class="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#8a3a2a]">{{ errorMessage }}</p>
      </div>
    </Card>

    <Card class="p-6 md:p-7">
      <div class="space-y-4">
        <div>
          <p class="text-xs uppercase tracking-[0.18em] text-[color:var(--foreground-muted)]">Monitoring & continuity</p>
          <h3 class="mt-2 text-2xl">Scheduled jobs, metrics, and continuity checks</h3>
        </div>
        <div v-if="scheduledJobStatus" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-4 py-4 text-sm text-[color:var(--foreground-soft)]">
          <p class="font-semibold text-[color:var(--foreground)]">Scheduler cadence · {{ scheduledJobStatus.timezone }}</p>
          <p class="mt-2">Inventory snapshot: {{ new Date(scheduledJobStatus.inventory_snapshot_next_at).toLocaleString() }}</p>
          <p>Monthly billing: {{ new Date(scheduledJobStatus.monthly_billing_next_at).toLocaleString() }}</p>
          <p>Penalty evaluation: {{ new Date(scheduledJobStatus.penalty_evaluation_next_at).toLocaleString() }}</p>
        </div>
        <div class="max-h-[220px] space-y-2 overflow-y-auto pr-1">
          <article v-for="run in scheduledJobStatus?.recent_runs ?? []" :key="run.id" class="rounded-[18px] border border-[color:var(--outline)] bg-[rgba(243,235,222,0.3)] px-3 py-2 text-sm text-[color:var(--foreground-soft)]">
            <p class="font-semibold text-[color:var(--foreground)]">{{ run.job_name.replaceAll('_', ' ') }} · {{ run.status }}</p>
            <p class="mt-1">{{ run.records_processed }} processed / {{ run.records_failed }} failed</p>
            <p class="mt-1 text-xs text-[color:var(--foreground-muted)]">{{ new Date(run.started_at).toLocaleString() }}</p>
          </article>
          <p v-if="!(scheduledJobStatus?.recent_runs?.length)" class="rounded-[18px] border border-dashed border-[color:var(--outline)] bg-white/70 px-3 py-3 text-sm text-[color:var(--foreground-soft)]">No worker-run job history has been recorded yet.</p>
        </div>
        <div class="max-h-[220px] space-y-2 overflow-y-auto pr-1">
          <article v-for="rollup in monitoringRollups" :key="rollup.id" class="rounded-[18px] border border-[color:var(--outline)] bg-white/82 px-3 py-2 text-sm text-[color:var(--foreground-soft)]">
            <p class="font-semibold text-[color:var(--foreground)]">{{ rollup.request_count }} requests · p95 {{ rollup.p95_latency_ms }}ms</p>
            <p class="mt-1">Error rate {{ rollup.error_rate_percent }}%</p>
            <div v-if="rollup.context_samples?.length" class="mt-2 space-y-1 text-xs text-[color:var(--foreground-muted)]">
              <p class="font-semibold uppercase tracking-[0.14em]">Linked request samples</p>
              <p v-for="sample in rollup.context_samples" :key="`${rollup.id}-${sample.correlation_id}-${sample.path}`">
                {{ sample.correlation_id }} · {{ sample.method }} {{ sample.path }} · actor {{ sample.actor_id ?? 'system' }}
              </p>
            </div>
          </article>
        </div>
        <div v-if="continuityControls.length" class="rounded-[18px] border border-[color:var(--outline)] bg-[rgba(231,226,249,0.32)] px-4 py-4 text-sm text-[color:var(--foreground-soft)]">
          <p class="font-semibold text-[color:var(--foreground)]">Continuity controls</p>
          <div class="mt-2 space-y-1.5">
            <p v-for="control in continuityControls" :key="control.label">
              <span class="font-medium text-[color:var(--foreground)]">{{ control.label }}:</span>
              {{ control.state }}
            </p>
          </div>
        </div>
      </div>
    </Card>
  </section>
</template>
