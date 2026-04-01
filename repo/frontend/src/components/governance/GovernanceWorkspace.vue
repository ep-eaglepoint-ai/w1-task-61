<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed } from 'vue'

import AuditMonitoringPanel from '@/components/governance/AuditMonitoringPanel.vue'
import DataCleansingPanel from '@/components/governance/DataCleansingPanel.vue'
import ExperimentsPanel from '@/components/governance/ExperimentsPanel.vue'
import FlagsPanel from '@/components/governance/FlagsPanel.vue'
import GovernanceSummaryPanel from '@/components/governance/GovernanceSummaryPanel.vue'
import RuntimeEvaluationPanel from '@/components/governance/RuntimeEvaluationPanel.vue'
import { useAuthStore } from '@/stores/auth'
import { useGovernanceStore } from '@/stores/governance'

const authStore = useAuthStore()
const governanceStore = useGovernanceStore()
const {
  actionState,
  auditLogs,
  cleansingRuns,
  environmentRecords,
  experimentAssignments,
  experiments,
  featureFlags,
  flagEvaluations,
  governanceError,
  isLoading,
  mappingProfiles,
  metrics,
  monitoringRollups,
  privacyAccessLogs,
  readiness,
  scheduledJobStatus,
} = storeToRefs(governanceStore)

const permissions = computed(() => ({
  canFlags: authStore.hasPermission('flags.manage'),
  canGenerateMonitoring: authStore.hasPermission('monitoring.read'),
  canMonitoring: authStore.hasPermission('monitoring.read'),
  canAudit: authStore.hasPermission('audit.read'),
  canCleansing: authStore.hasPermission('data_cleansing.manage'),
}))

</script>

<template>
  <div class="grid gap-5">
    <GovernanceSummaryPanel :metrics="metrics" />
    <FlagsPanel
      v-if="permissions.canFlags || featureFlags.length > 0"
      :can-manage-flags="permissions.canFlags"
      :error-message="governanceError"
      :feature-flags="featureFlags"
      :is-submitting="actionState === 'submitting'"
      @create-flag="governanceStore.createFlag"
      @transition-flag="governanceStore.transitionFlag"
    />
    <ExperimentsPanel
      v-if="permissions.canFlags || experiments.length > 0"
      :can-manage-experiments="permissions.canFlags"
      :error-message="governanceError"
      :experiments="experiments"
      :feature-flags="featureFlags"
      :is-submitting="actionState === 'submitting'"
      @create-experiment="governanceStore.createExperimentItem"
    />
    <RuntimeEvaluationPanel :experiment-assignments="experimentAssignments" :flag-evaluations="flagEvaluations" />
    <AuditMonitoringPanel
      v-if="permissions.canAudit || permissions.canMonitoring"
      :audit-logs="auditLogs"
      :can-generate-monitoring="permissions.canGenerateMonitoring"
      :error-message="governanceError"
      :is-submitting="actionState === 'submitting'"
      :monitoring-rollups="monitoringRollups"
      :privacy-access-logs="privacyAccessLogs"
      :readiness="readiness"
      :scheduled-job-status="scheduledJobStatus"
      @generate-monitoring="governanceStore.generateMonitoring"
    />
    <DataCleansingPanel
      v-if="permissions.canCleansing"
      :cleansing-runs="cleansingRuns"
      :environment-records="environmentRecords"
      :error-message="governanceError"
      :is-submitting="actionState === 'submitting'"
      :mapping-profiles="mappingProfiles"
      @create-mapping-profile="governanceStore.createMappingProfile"
      @run-import="governanceStore.runDataCleansingImport"
    />
    <p v-if="isLoading" class="text-sm text-[color:var(--foreground-soft)]">Loading governance workspace…</p>
  </div>
</template>
