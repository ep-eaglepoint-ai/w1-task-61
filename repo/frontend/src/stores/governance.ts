import type {
  AuditLogSummary,
  DataCleansingRunSummary,
  EnvironmentMappingProfileCreatePayload,
  EnvironmentMappingProfileSummary,
  EnvironmentImportPayload,
  EnvironmentRecordSummary,
  ExperimentAssignmentSummary,
  ExperimentCreatePayload,
  ExperimentSummary,
  FeatureFlagEvaluationSummary,
  FeatureFlagActionPayload,
  FeatureFlagCreatePayload,
  FeatureFlagSummary,
  PrivacyAccessLogSummary,
  ScheduledJobStatusSummary,
  MonitoringRollupSummary,
  SystemReadinessSummary,
} from '@leaseops/shared'
import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'

import { getJson, requestJson } from '@/lib/api'
import { useAuthStore } from '@/stores/auth'

export const useGovernanceStore = defineStore('governance', () => {
  const authStore = useAuthStore()

  function canGenerateMonitoring() {
    return authStore.hasPermission('monitoring.read')
  }

  async function readScoped<T>(
    allowed: boolean,
    loader: () => Promise<T>,
    fallback: T,
    context: string,
  ): Promise<T> {
    if (!allowed) {
      return fallback
    }

    try {
      return await loader()
    } catch (error) {
      const message = error instanceof Error ? error.message : `Unable to load ${context}.`
      governanceError.value = governanceError.value ? `${governanceError.value} ${message}` : message
      return fallback
    }
  }

  const auditLogs = shallowRef<AuditLogSummary[]>([])
  const privacyAccessLogs = shallowRef<PrivacyAccessLogSummary[]>([])
  const featureFlags = shallowRef<FeatureFlagSummary[]>([])
  const experiments = shallowRef<ExperimentSummary[]>([])
  const flagEvaluations = shallowRef<FeatureFlagEvaluationSummary[]>([])
  const experimentAssignments = shallowRef<ExperimentAssignmentSummary[]>([])
  const scheduledJobStatus = shallowRef<ScheduledJobStatusSummary | null>(null)
  const monitoringRollups = shallowRef<MonitoringRollupSummary[]>([])
  const cleansingRuns = shallowRef<DataCleansingRunSummary[]>([])
  const environmentRecords = shallowRef<EnvironmentRecordSummary[]>([])
  const mappingProfiles = shallowRef<EnvironmentMappingProfileSummary[]>([])
  const readiness = shallowRef<SystemReadinessSummary | null>(null)
  const governanceError = shallowRef('')
  const isLoading = shallowRef(false)
  const actionState = shallowRef<'idle' | 'submitting'>('idle')

  const metrics = computed(() => ({
    auditCount: auditLogs.value.length,
    privacyReads: privacyAccessLogs.value.length,
    activeFlags: featureFlags.value.filter((flag) => flag.status === 'active').length,
    experiments: experiments.value.length,
    latestP95: monitoringRollups.value[0]?.p95_latency_ms ?? 0,
    cleansingRuns: cleansingRuns.value.length,
    recentJobRuns: scheduledJobStatus.value?.recent_runs?.length ?? 0,
  }))

  function resetState() {
    auditLogs.value = []
    privacyAccessLogs.value = []
    featureFlags.value = []
    experiments.value = []
    flagEvaluations.value = []
    experimentAssignments.value = []
    scheduledJobStatus.value = null
    monitoringRollups.value = []
    cleansingRuns.value = []
    environmentRecords.value = []
    mappingProfiles.value = []
    readiness.value = null
    governanceError.value = ''
    isLoading.value = false
    actionState.value = 'idle'
  }

  async function loadWorkspaceData() {
    if (!authStore.accessToken) return
    isLoading.value = true
    governanceError.value = ''
    const canReadAudit = authStore.hasPermission('audit.read')
    const canReadMonitoring = authStore.hasPermission('monitoring.read')
    const canManageCleansing = authStore.hasPermission('data_cleansing.manage')

    try {
      const [auditData, privacyData, flagData, experimentData, flagEvaluationData, experimentAssignmentData, jobStatusData, rollupData, mappingProfileData, cleansingData, readinessData] = await Promise.all([
        readScoped(canReadAudit, () => getJson<AuditLogSummary[]>('/api/v1/audit/logs', { accessToken: authStore.accessToken }), [], 'audit logs'),
        readScoped(canReadAudit, () => getJson<PrivacyAccessLogSummary[]>('/api/v1/audit/privacy-access', { accessToken: authStore.accessToken }), [], 'privacy access history'),
        readScoped(canReadAudit, () => getJson<FeatureFlagSummary[]>('/api/v1/flags', { accessToken: authStore.accessToken }), [], 'feature flags'),
        readScoped(canReadAudit, () => getJson<ExperimentSummary[]>('/api/v1/experiments', { accessToken: authStore.accessToken }), [], 'experiments'),
        readScoped(true, () => getJson<FeatureFlagEvaluationSummary[]>('/api/v1/flags/evaluations', { accessToken: authStore.accessToken }), [], 'flag evaluations'),
        readScoped(true, () => getJson<ExperimentAssignmentSummary[]>('/api/v1/experiments/evaluations', { accessToken: authStore.accessToken }), [], 'experiment assignments'),
        readScoped(canReadMonitoring, () => getJson<ScheduledJobStatusSummary>('/api/v1/jobs/status', { accessToken: authStore.accessToken }), null, 'scheduled job status'),
        readScoped(canReadMonitoring, () => getJson<MonitoringRollupSummary[]>('/api/v1/monitoring/rollups', { accessToken: authStore.accessToken }), [], 'monitoring rollups'),
        readScoped(canManageCleansing, () => getJson<EnvironmentMappingProfileSummary[]>('/api/v1/data-cleansing/mapping-profiles', { accessToken: authStore.accessToken }), [], 'mapping profiles'),
        readScoped(canManageCleansing, () => getJson<{ runs: DataCleansingRunSummary[]; records: EnvironmentRecordSummary[] }>('/api/v1/data-cleansing/runs', { accessToken: authStore.accessToken }), { runs: [], records: [] }, 'data-cleansing runs'),
        readScoped(canReadMonitoring, () => getJson<SystemReadinessSummary>('/api/v1/system/readiness', { accessToken: authStore.accessToken }), null, 'system readiness'),
      ])

      auditLogs.value = auditData
      privacyAccessLogs.value = privacyData
      featureFlags.value = flagData
      experiments.value = experimentData
      flagEvaluations.value = flagEvaluationData
      experimentAssignments.value = experimentAssignmentData
      scheduledJobStatus.value = jobStatusData
      monitoringRollups.value = rollupData
      mappingProfiles.value = mappingProfileData
      cleansingRuns.value = cleansingData.runs
      environmentRecords.value = cleansingData.records
      readiness.value = readinessData
    } finally {
      isLoading.value = false
    }
  }

  async function submitAction<T>(path: string, body: unknown = {}) {
    if (!authStore.accessToken || !authStore.csrfToken) return null
    actionState.value = 'submitting'
    governanceError.value = ''
    try {
      return await requestJson<T>(path, {
        method: 'POST',
        accessToken: authStore.accessToken,
        csrfToken: authStore.csrfToken,
        signed: true,
        body,
      })
    } catch (error) {
      governanceError.value = error instanceof Error ? error.message : 'Unable to complete the governance action.'
      return null
    } finally {
      actionState.value = 'idle'
    }
  }

  async function createFlag(payload: FeatureFlagCreatePayload) {
    const result = await submitAction<FeatureFlagSummary[]>('/api/v1/flags', payload)
    if (result) featureFlags.value = result
  }

  async function createExperimentItem(payload: ExperimentCreatePayload) {
    const result = await submitAction<ExperimentSummary[]>('/api/v1/experiments', payload)
    if (result) experiments.value = result
  }

  async function transitionFlag(flagId: string, action: 'activate' | 'pause' | 'rollback' | 'archive', payload: FeatureFlagActionPayload = {}) {
    const result = await submitAction<FeatureFlagSummary[]>(`/api/v1/flags/${flagId}/${action}`, payload)
    if (result) featureFlags.value = result
  }

  async function generateMonitoring() {
    if (!canGenerateMonitoring()) {
      governanceError.value = 'You do not have permission to generate monitoring rollups.'
      return
    }

    const result = await submitAction<MonitoringRollupSummary[]>('/api/v1/monitoring/rollups')
    if (result) monitoringRollups.value = result
  }

  async function runDataCleansingImport(payload: EnvironmentImportPayload) {
    const result = await submitAction<{ runs: DataCleansingRunSummary[]; records: EnvironmentRecordSummary[] }>('/api/v1/data-cleansing/runs', payload)
    if (result) {
      cleansingRuns.value = result.runs
      environmentRecords.value = result.records
    }
  }

  async function createMappingProfile(payload: EnvironmentMappingProfileCreatePayload) {
    const result = await submitAction<EnvironmentMappingProfileSummary[]>('/api/v1/data-cleansing/mapping-profiles', payload)
    if (result) mappingProfiles.value = result
  }

  return {
    actionState,
    auditLogs,
    privacyAccessLogs,
    cleansingRuns,
    createExperimentItem,
    createFlag,
    createMappingProfile,
    environmentRecords,
    experiments,
    experimentAssignments,
    featureFlags,
    flagEvaluations,
    generateMonitoring,
    governanceError,
    isLoading,
    loadWorkspaceData,
    mappingProfiles,
    metrics,
    monitoringRollups,
    resetState,
    scheduledJobStatus,
    readiness,
    runDataCleansingImport,
    transitionFlag,
  }
})
