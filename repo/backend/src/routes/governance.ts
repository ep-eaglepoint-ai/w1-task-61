import Router from '@koa/router'
import type {
  AuditLogSummary,
  CollectionPage,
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
  MonitoringRollupSummary,
  PrivacyAccessLogSummary,
  ScheduledJobStatusSummary,
  SystemReadinessSummary,
} from '@leaseops/shared'

import type { AppConfig } from '../config.js'
import type { DatabaseClient } from '../db/client.js'
import { applyCollectionView, matchesAnyText, readQueryNumber, readQueryString, readSortDirection, wantsPagedResponse } from '../lib/collections.js'
import { createSuccess } from '../lib/http.js'
import { HttpError } from '../lib/http-error.js'
import { requireAuth, requireCsrf, requirePermission, requireSignedRequest } from '../modules/auth/middleware.js'
import {
  createFeatureFlag,
  createEnvironmentMappingProfile,
  createExperiment,
  evaluateExperiments,
  evaluateFeatureFlags,
  generateMonitoringRollup,
  getAuditLogs,
  getDataCleansing,
  getEnvironmentMappingProfiles,
  getExperiments,
  getFeatureFlags,
  getMonitoringRollups,
  getPrivacyAccessLogs,
  getScheduledJobStatus,
  getSystemReadiness,
  runDataCleansing,
  transitionFeatureFlag,
} from '../modules/governance/service.js'

function ctxFor(config: AppConfig, database: DatabaseClient) {
  return { config, database }
}

export function createGovernanceRouter(config: AppConfig, database: DatabaseClient): Router {
  const router = new Router()

  router.get('/audit/logs', requireAuth(config, database), requirePermission('audit.read'), async (ctx) => {
    const payload = await getAuditLogs(ctxFor(config, database))
    const query = readQueryString(ctx.query.q)
    const action = readQueryString(ctx.query.action)
    const view = applyCollectionView(payload.filter((entry) => (!action || entry.action === action)
      && matchesAnyText(query, [entry.event_type, entry.summary, entry.resource_type, entry.resource_id])), {
      defaultSortBy: 'created_at',
      sortAccessors: {
        action: (entry) => entry.action,
        created_at: (entry) => entry.created_at,
        event_type: (entry) => entry.event_type,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<AuditLogSummary>>(view as CollectionPage<AuditLogSummary>, ctx.state.correlationId)
      : createSuccess<AuditLogSummary[]>(view as AuditLogSummary[], ctx.state.correlationId)
  })

  router.get('/audit/privacy-access', requireAuth(config, database), requirePermission('audit.read'), async (ctx) => {
    const payload = await getPrivacyAccessLogs(ctxFor(config, database))
    const query = readQueryString(ctx.query.q)
    const fieldGroup = readQueryString(ctx.query.field_group)
    const view = applyCollectionView(payload.filter((entry) => (!fieldGroup || entry.field_group === fieldGroup)
      && matchesAnyText(query, [entry.resource_type, entry.resource_id, entry.reason, entry.field_group])), {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (entry) => entry.created_at,
        field_group: (entry) => entry.field_group,
        resource_type: (entry) => entry.resource_type,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<PrivacyAccessLogSummary>>(view as CollectionPage<PrivacyAccessLogSummary>, ctx.state.correlationId)
      : createSuccess<PrivacyAccessLogSummary[]>(view as PrivacyAccessLogSummary[], ctx.state.correlationId)
  })

  router.get('/jobs/status', requireAuth(config, database), requirePermission('monitoring.read'), async (ctx) => {
    const payload = await getScheduledJobStatus(ctxFor(config, database))
    ctx.body = createSuccess<ScheduledJobStatusSummary>(payload, ctx.state.correlationId)
  })

  router.get('/flags', requireAuth(config, database), requirePermission('audit.read'), async (ctx) => {
    const payload = await getFeatureFlags(ctxFor(config, database))
    const status = readQueryString(ctx.query.status)
    const query = readQueryString(ctx.query.q)
    const view = applyCollectionView(payload.filter((entry) => (!status || entry.status === status)
      && matchesAnyText(query, [entry.flag_key, entry.label, entry.description])), {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (entry) => entry.created_at,
        flag_key: (entry) => entry.flag_key,
        rollout_percent: (entry) => entry.rollout_percent,
        status: (entry) => entry.status,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<FeatureFlagSummary>>(view as CollectionPage<FeatureFlagSummary>, ctx.state.correlationId)
      : createSuccess<FeatureFlagSummary[]>(view as FeatureFlagSummary[], ctx.state.correlationId)
  })

  router.get('/experiments', requireAuth(config, database), requirePermission('audit.read'), async (ctx) => {
    const payload = await getExperiments(ctxFor(config, database))
    const status = readQueryString(ctx.query.status)
    const query = readQueryString(ctx.query.q)
    const view = applyCollectionView(payload.filter((entry) => (!status || entry.status === status)
      && matchesAnyText(query, [entry.experiment_key, entry.label])), {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (entry) => entry.created_at,
        experiment_key: (entry) => entry.experiment_key,
        label: (entry) => entry.label,
        status: (entry) => entry.status,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<ExperimentSummary>>(view as CollectionPage<ExperimentSummary>, ctx.state.correlationId)
      : createSuccess<ExperimentSummary[]>(view as ExperimentSummary[], ctx.state.correlationId)
  })

  router.get('/flags/evaluations', requireAuth(config, database), async (ctx) => {
    const payload = await evaluateFeatureFlags(ctxFor(config, database), ctx.state.auth!)
    ctx.body = createSuccess<FeatureFlagEvaluationSummary[]>(payload, ctx.state.correlationId)
  })

  router.get('/experiments/evaluations', requireAuth(config, database), async (ctx) => {
    const payload = await evaluateExperiments(ctxFor(config, database), ctx.state.auth!)
    ctx.body = createSuccess<ExperimentAssignmentSummary[]>(payload, ctx.state.correlationId)
  })

  router.post('/flags', requireAuth(config, database), requirePermission('flags.manage'), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const body = ctx.request.body as FeatureFlagCreatePayload
    if (!body) throw new HttpError(422, 'VALIDATION_ERROR', 'Feature flag payload is required.')
    const payload = await createFeatureFlag(ctxFor(config, database), ctx.state.auth!.userId, ctx.state.correlationId, body)
    ctx.status = 201
    ctx.body = createSuccess<FeatureFlagSummary[]>(payload, ctx.state.correlationId)
  })

  for (const action of ['activate', 'pause', 'rollback', 'archive'] as const) {
    router.post(`/flags/:flagId/${action}`, requireAuth(config, database), requirePermission('flags.manage'), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
      const body = (ctx.request.body as FeatureFlagActionPayload) ?? {}
      const payload = await transitionFeatureFlag(ctxFor(config, database), ctx.state.auth!.userId, ctx.state.correlationId, ctx.params.flagId, action, body)
      ctx.body = createSuccess<FeatureFlagSummary[]>(payload, ctx.state.correlationId)
    })
  }

  router.post('/experiments', requireAuth(config, database), requirePermission('flags.manage'), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const body = ctx.request.body as ExperimentCreatePayload
    if (!body) throw new HttpError(422, 'VALIDATION_ERROR', 'Experiment payload is required.')
    const payload = await createExperiment(ctxFor(config, database), ctx.state.auth!.userId, ctx.state.correlationId, body)
    ctx.status = 201
    ctx.body = createSuccess<ExperimentSummary[]>(payload, ctx.state.correlationId)
  })

  router.get('/monitoring/rollups', requireAuth(config, database), requirePermission('monitoring.read'), async (ctx) => {
    const payload = await getMonitoringRollups(ctxFor(config, database))
    const view = applyCollectionView(payload, {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (entry) => entry.created_at,
        error_rate_percent: (entry) => entry.error_rate_percent,
        p95_latency_ms: (entry) => entry.p95_latency_ms,
        request_count: (entry) => entry.request_count,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })
    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<MonitoringRollupSummary>>(view as CollectionPage<MonitoringRollupSummary>, ctx.state.correlationId)
      : createSuccess<MonitoringRollupSummary[]>(view as MonitoringRollupSummary[], ctx.state.correlationId)
  })

  router.post('/monitoring/rollups', requireAuth(config, database), requirePermission('monitoring.read'), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const payload = await generateMonitoringRollup(ctxFor(config, database), ctx.state.auth!.userId, ctx.state.correlationId)
    ctx.status = 201
    ctx.body = createSuccess<MonitoringRollupSummary[]>(payload, ctx.state.correlationId)
  })

  router.get('/data-cleansing/runs', requireAuth(config, database), requirePermission('data_cleansing.manage'), async (ctx) => {
    const payload = await getDataCleansing(ctxFor(config, database))
    const runQuery = readQueryString(ctx.query.run_q)
    const runStatus = readQueryString(ctx.query.run_status)
    const runsView = applyCollectionView(payload.runs.filter((entry) => (!runStatus || entry.status === runStatus)
      && matchesAnyText(runQuery, [entry.label, entry.mapping_profile_name])), {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (entry) => entry.created_at,
        invalid_count: (entry) => entry.invalid_count,
        label: (entry) => entry.label,
        status: (entry) => entry.status,
      },
      page: readQueryNumber(ctx.query.run_page),
      pageSize: readQueryNumber(ctx.query.run_page_size),
      sortBy: readQueryString(ctx.query.run_sort_by),
      sortOrder: readSortDirection(ctx.query.run_sort_order),
    })
    const recordQuery = readQueryString(ctx.query.record_q)
    const recordStatus = readQueryString(ctx.query.record_status)
    const recordsView = applyCollectionView(payload.records.filter((entry) => (!recordStatus || entry.row_status === recordStatus)
      && matchesAnyText(recordQuery, [entry.warehouse_name, entry.run_id])), {
      defaultSortBy: 'recorded_at',
      sortAccessors: {
        recorded_at: (entry) => entry.recorded_at,
        row_status: (entry) => entry.row_status,
        temperature_c: (entry) => entry.temperature_c,
        warehouse_name: (entry) => entry.warehouse_name,
      },
      page: readQueryNumber(ctx.query.record_page),
      pageSize: readQueryNumber(ctx.query.record_page_size),
      sortBy: readQueryString(ctx.query.record_sort_by),
      sortOrder: readSortDirection(ctx.query.record_sort_order),
    })
    ctx.body = createSuccess<{ runs: DataCleansingRunSummary[] | CollectionPage<DataCleansingRunSummary>; records: EnvironmentRecordSummary[] | CollectionPage<EnvironmentRecordSummary> }>({
      runs: runsView as DataCleansingRunSummary[] | CollectionPage<DataCleansingRunSummary>,
      records: recordsView as EnvironmentRecordSummary[] | CollectionPage<EnvironmentRecordSummary>,
    }, ctx.state.correlationId)
  })

  router.get('/data-cleansing/mapping-profiles', requireAuth(config, database), requirePermission('data_cleansing.manage'), async (ctx) => {
    const payload = await getEnvironmentMappingProfiles(ctxFor(config, database))
    ctx.body = createSuccess<EnvironmentMappingProfileSummary[]>(payload, ctx.state.correlationId)
  })

  router.post('/data-cleansing/mapping-profiles', requireAuth(config, database), requirePermission('data_cleansing.manage'), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const body = ctx.request.body as EnvironmentMappingProfileCreatePayload
    if (!body) throw new HttpError(422, 'VALIDATION_ERROR', 'Mapping profile payload is required.')
    const payload = await createEnvironmentMappingProfile(ctxFor(config, database), ctx.state.auth!.userId, ctx.state.correlationId, body)
    ctx.status = 201
    ctx.body = createSuccess<EnvironmentMappingProfileSummary[]>(payload, ctx.state.correlationId)
  })

  router.post('/data-cleansing/runs', requireAuth(config, database), requirePermission('data_cleansing.manage'), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const body = ctx.request.body as EnvironmentImportPayload
    if (!body) throw new HttpError(422, 'VALIDATION_ERROR', 'Data cleansing payload is required.')
    const payload = await runDataCleansing(ctxFor(config, database), ctx.state.auth!.userId, ctx.state.correlationId, body)
    ctx.status = 201
    ctx.body = createSuccess<{ runs: DataCleansingRunSummary[]; records: EnvironmentRecordSummary[] }>(payload, ctx.state.correlationId)
  })

  router.get('/system/readiness', requireAuth(config, database), requirePermission('monitoring.read'), async (ctx) => {
    const payload = getSystemReadiness()
    ctx.body = createSuccess<SystemReadinessSummary>(payload, ctx.state.correlationId)
  })

  return router
}
