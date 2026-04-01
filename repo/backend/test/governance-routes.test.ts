import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const authState = vi.hoisted(() => ({
  value: {
    userId: 'user_1',
    username: 'admin',
    displayName: 'Admin User',
    roles: ['administrator'],
    permissions: ['flags.manage', 'audit.read', 'monitoring.read', 'data_cleansing.manage'],
    sessionId: 'sess_1',
    accessToken: 'access-token',
    csrfTokenHash: 'csrf-hash',
  },
}))

const governanceServiceMocks = vi.hoisted(() => ({
  createEnvironmentMappingProfile: vi.fn(),
  createExperiment: vi.fn(),
  createFeatureFlag: vi.fn(),
  evaluateExperiments: vi.fn(),
  evaluateFeatureFlags: vi.fn(),
  generateMonitoringRollup: vi.fn(),
  getAuditLogs: vi.fn(),
  getDataCleansing: vi.fn(),
  getEnvironmentMappingProfiles: vi.fn(),
  getExperiments: vi.fn(),
  getFeatureFlags: vi.fn(),
  getMonitoringRollups: vi.fn(),
  getPrivacyAccessLogs: vi.fn(),
  getScheduledJobStatus: vi.fn(),
  getSystemReadiness: vi.fn(),
  runDataCleansing: vi.fn(),
  transitionFeatureFlag: vi.fn(),
}))

vi.mock('../src/modules/auth/middleware.js', () => ({
  requireAuth: () => async (ctx: { state: { auth?: unknown } }, next: () => Promise<void>) => {
    ctx.state.auth = authState.value
    await next()
  },
  requireCsrf: () => async (_ctx: unknown, next: () => Promise<void>) => next(),
  requirePermission: (permissionKey: string) => async (_ctx: unknown, next: () => Promise<void>) => {
    if (!authState.value.permissions.includes(permissionKey)) {
      const { HttpError } = await import('../src/lib/http-error.js')
      throw new HttpError(403, 'FORBIDDEN', 'You do not have permission to perform this action.', { permission: permissionKey })
    }
    await next()
  },
  requireSignedRequest: () => async (_ctx: unknown, next: () => Promise<void>) => next(),
}))

vi.mock('../src/modules/governance/service.js', () => ({
  createEnvironmentMappingProfile: governanceServiceMocks.createEnvironmentMappingProfile,
  createExperiment: governanceServiceMocks.createExperiment,
  createFeatureFlag: governanceServiceMocks.createFeatureFlag,
  evaluateExperiments: governanceServiceMocks.evaluateExperiments,
  evaluateFeatureFlags: governanceServiceMocks.evaluateFeatureFlags,
  generateMonitoringRollup: governanceServiceMocks.generateMonitoringRollup,
  getAuditLogs: governanceServiceMocks.getAuditLogs,
  getDataCleansing: governanceServiceMocks.getDataCleansing,
  getEnvironmentMappingProfiles: governanceServiceMocks.getEnvironmentMappingProfiles,
  getExperiments: governanceServiceMocks.getExperiments,
  getFeatureFlags: governanceServiceMocks.getFeatureFlags,
  getMonitoringRollups: governanceServiceMocks.getMonitoringRollups,
  getPrivacyAccessLogs: governanceServiceMocks.getPrivacyAccessLogs,
  getScheduledJobStatus: governanceServiceMocks.getScheduledJobStatus,
  getSystemReadiness: governanceServiceMocks.getSystemReadiness,
  runDataCleansing: governanceServiceMocks.runDataCleansing,
  transitionFeatureFlag: governanceServiceMocks.transitionFeatureFlag,
}))

import { HttpError } from '../src/lib/http-error.js'
import { loadConfig } from '../src/config.js'
import { createGovernanceRouter } from '../src/routes/governance.js'
import { createRouteTestApp } from './route-test-app.js'

process.env.APP_NAME ??= 'LeaseOps Inventory & Billing Management Suite'
process.env.NODE_ENV ??= 'test'
process.env.PORT ??= '3000'
process.env.APP_VERSION ??= '0.1.0-test'
process.env.DB_HOST ??= '127.0.0.1'
process.env.DB_PORT ??= '3306'
process.env.DB_USER ??= 'leaseops'
process.env.DB_PASSWORD ??= 'leaseops'
process.env.DB_NAME ??= 'leaseops'
process.env.APP_JWT_SECRET ??= 'test-secret'
process.env.TOTP_ISSUER ??= 'LeaseOps Test'
process.env.BOOTSTRAP_ADMIN_USERNAME ??= 'admin'
process.env.BOOTSTRAP_ADMIN_PASSWORD ??= 'StrongPassword123!'
process.env.BOOTSTRAP_ADMIN_DISPLAY_NAME ??= 'Admin User'
process.env.BOOTSTRAP_ADMIN_EMAIL ??= 'admin@leaseops.local'
process.env.FIELD_ENCRYPTION_KEY ??= 'test-field-key'

describe('governance routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    governanceServiceMocks.getFeatureFlags.mockResolvedValue([
      {
        id: 'flag_1',
        flag_key: 'ops-v2',
        label: 'Ops V2',
        status: 'active',
        rollout_percent: 100,
        allowed_roles: ['operations_manager'],
        description: 'Ops workspace rollout',
        created_at: '2026-04-01T00:00:00Z',
      },
      {
        id: 'flag_2',
        flag_key: 'billing-v2',
        label: 'Billing V2',
        status: 'paused',
        rollout_percent: 50,
        allowed_roles: ['billing_specialist'],
        description: 'Billing workspace rollout',
        created_at: '2026-04-02T00:00:00Z',
      },
    ])
    governanceServiceMocks.transitionFeatureFlag.mockResolvedValue([
      {
        id: 'flag_1',
        flag_key: 'ops-v2',
        label: 'Ops V2',
        status: 'rolled_back',
        rollout_percent: 100,
        allowed_roles: ['operations_manager'],
        description: 'Ops workspace rollout',
        created_at: '2026-04-01T00:00:00Z',
      },
    ])
    governanceServiceMocks.evaluateFeatureFlags.mockResolvedValue([
      {
        flag_id: 'flag_1',
        flag_key: 'ops-v2',
        label: 'Ops V2',
        status: 'active',
        enabled: true,
        reason: 'enabled',
        rollout_percent: 100,
        bucket_percent: 12.5,
      },
    ])
    governanceServiceMocks.evaluateExperiments.mockResolvedValue([
      {
        experiment_id: 'experiment_1',
        experiment_key: 'ops-banner',
        label: 'Ops banner',
        status: 'active',
        linked_flag_id: 'flag_1',
        linked_flag_enabled: true,
        assigned_variant: { id: 'variant_1', key: 'control', label: 'Control', allocation_percent: 50 },
        bucket_percent: 12.5,
      },
    ])
    governanceServiceMocks.getDataCleansing.mockResolvedValue({ runs: [], records: [] })
  })

  it('returns paged feature-flag collections with route-level filtering', async () => {
    const app = createRouteTestApp(createGovernanceRouter(loadConfig(), {} as never))

    const response = await request(app.callback())
      .get('/flags?page=1&page_size=1&status=paused&sort_by=created_at&sort_order=desc')

    expect(response.status).toBe(200)
    expect(response.body.data).toMatchObject({
      items: [expect.objectContaining({ id: 'flag_2', status: 'paused' })],
      total: 1,
      page: 1,
      page_size: 1,
    })
  })

  it('passes flag transition actions through the HTTP contract', async () => {
    const app = createRouteTestApp(createGovernanceRouter(loadConfig(), {} as never))

    const response = await request(app.callback())
      .post('/flags/flag_1/rollback')
      .send({ note: 'Rollback after incident review' })

    expect(response.status).toBe(200)
    expect(response.body.data[0]).toMatchObject({ id: 'flag_1', status: 'rolled_back' })
  })

  it('returns current-user runtime evaluation payloads', async () => {
    const app = createRouteTestApp(createGovernanceRouter(loadConfig(), {} as never))

    const [flagResponse, experimentResponse] = await Promise.all([
      request(app.callback()).get('/flags/evaluations'),
      request(app.callback()).get('/experiments/evaluations'),
    ])

    expect(flagResponse.status).toBe(200)
    expect(flagResponse.body.data[0]).toMatchObject({ flag_id: 'flag_1', enabled: true })
    expect(experimentResponse.status).toBe(200)
    expect(experimentResponse.body.data[0]).toMatchObject({ experiment_id: 'experiment_1' })
  })

  it('returns validation failures for malformed data-cleansing payloads', async () => {
    governanceServiceMocks.runDataCleansing.mockRejectedValue(new HttpError(422, 'VALIDATION_ERROR', 'source_timezone must be a valid IANA timezone identifier.'))
    const app = createRouteTestApp(createGovernanceRouter(loadConfig(), {} as never))

    const response = await request(app.callback())
      .post('/data-cleansing/runs')
      .send({ label: 'Bad import', mapping_profile_id: 'mapping_1', source_timezone: 'Mars/Phobos', rows: [] })

    expect(response.status).toBe(422)
    expect(response.body.error.code).toBe('VALIDATION_ERROR')
  })
})
