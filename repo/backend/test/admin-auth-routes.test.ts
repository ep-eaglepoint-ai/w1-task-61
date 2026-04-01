import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const authState = vi.hoisted(() => ({
  value: {
    userId: 'user_admin',
    username: 'admin',
    displayName: 'Admin User',
    roles: ['administrator'],
    permissions: ['users.manage', 'sessions.read', 'sessions.revoke'],
    sessionId: 'sess_admin',
    accessToken: 'access-token',
    csrfTokenHash: 'csrf-hash',
  },
}))

const authServiceMocks = vi.hoisted(() => ({
  adminResetMfa: vi.fn(),
  completeMfaEnrollment: vi.fn(),
  createManagedUser: vi.fn(),
  getCurrentSessions: vi.fn(),
  getCurrentUser: vi.fn(),
  getManagedSessions: vi.fn(),
  getManagedUserDetail: vi.fn(),
  introspectOAuthAccessToken: vi.fn(),
  issueOAuthTokenFromPasswordGrant: vi.fn(),
  issueOAuthTokenFromRefreshGrant: vi.fn(),
  listManagedUsers: vi.fn(),
  loginWithPassword: vi.fn(),
  logoutCurrentSession: vi.fn(),
  refreshAccessToken: vi.fn(),
  revokeManagedSessions: vi.fn(),
  resetCurrentUserMfa: vi.fn(),
  revokeUserSession: vi.fn(),
  startMfaEnrollment: vi.fn(),
  updateManagedUser: vi.fn(),
  verifyLoginMfa: vi.fn(),
}))

vi.mock('../src/modules/auth/middleware.js', () => ({
  requireAuth: () => async (ctx: { state: { auth?: unknown } }, next: () => Promise<void>) => {
    ctx.state.auth = authState.value
    await next()
  },
  requireAdmin: () => [
    async (ctx: { state: { auth?: unknown } }, next: () => Promise<void>) => {
      ctx.state.auth = authState.value
      await next()
    },
    async (_ctx: unknown, next: () => Promise<void>) => next(),
  ],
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

vi.mock('../src/modules/auth/service.js', () => authServiceMocks)

import { loadConfig } from '../src/config.js'
import { createAdminRouter } from '../src/routes/admin.js'
import { createAuthRouter } from '../src/routes/auth.js'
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

describe('admin and auth session routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.value.permissions = ['users.manage', 'sessions.read', 'sessions.revoke']
    authServiceMocks.getManagedSessions.mockResolvedValue([
      {
        id: 'sess_user_1',
        user_id: 'user_warehouse_1',
        username: 'warehouse.1',
        user_display_name: 'Warehouse User',
        user_roles: ['warehouse_clerk'],
        device_label: 'Scanner cart',
        is_current: false,
        last_activity_at: '2026-04-01T10:00:00Z',
        expires_at: '2026-04-01T18:00:00Z',
        revoked_at: null,
      },
    ])
    authServiceMocks.getCurrentSessions.mockResolvedValue([
      {
        id: 'sess_admin',
        device_label: 'Admin laptop',
        is_current: true,
        last_activity_at: '2026-04-01T10:00:00Z',
        expires_at: '2026-04-01T18:00:00Z',
        revoked_at: null,
      },
    ])
    authServiceMocks.getManagedUserDetail.mockResolvedValue({
      id: 'user_warehouse_1',
      username: 'warehouse.1',
      display_name: 'Warehouse User',
      email: 'warehouse.1@leaseops.local',
      status: 'active',
      require_mfa: false,
      mfa_enrolled: false,
      roles: ['warehouse_clerk'],
      tag_ids: ['tag_seed_high_priority'],
      persona_ids: ['persona_seed_dispatch'],
    })
    authServiceMocks.issueOAuthTokenFromPasswordGrant.mockResolvedValue({
      access_token: 'oauth-access',
      refresh_token: 'oauth-refresh',
      token_type: 'Bearer',
      expires_in: 1800,
      scope: 'orders.read',
    })
    authServiceMocks.introspectOAuthAccessToken.mockResolvedValue({
      active: true,
      sub: 'user_admin',
      username: 'admin',
      scope: 'users.manage sessions.read',
      exp: 1,
      iat: 1,
      sid: 'sess_admin',
    })
    authServiceMocks.revokeManagedSessions.mockResolvedValue({ success: true })
  })

  it('lists cross-user admin session inventory', async () => {
    const app = createRouteTestApp(createAdminRouter(loadConfig(), {} as never))

    const response = await request(app.callback()).get('/admin/sessions')

    expect(response.status).toBe(200)
    expect(response.body.data[0]).toMatchObject({
      username: 'warehouse.1',
      user_display_name: 'Warehouse User',
      device_label: 'Scanner cart',
    })
  })

  it('revokes another user session through the existing auth route for administrators', async () => {
    const app = createRouteTestApp(createAuthRouter(loadConfig(), {} as never))

    const response = await request(app.callback())
      .post('/auth/sessions/sess_user_1/revoke')
      .send({})

    expect(response.status).toBe(200)
    expect(authServiceMocks.revokeUserSession).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ userId: 'user_admin' }), 'sess_user_1')
  })

  it('returns managed user detail including targeting assignments', async () => {
    const app = createRouteTestApp(createAdminRouter(loadConfig(), {} as never))

    const response = await request(app.callback()).get('/admin/users/user_warehouse_1')

    expect(response.status).toBe(200)
    expect(response.body.data).toMatchObject({
      id: 'user_warehouse_1',
      tag_ids: ['tag_seed_high_priority'],
      persona_ids: ['persona_seed_dispatch'],
    })
  })

  it('revokes all sessions for a managed user through the admin route', async () => {
    const app = createRouteTestApp(createAdminRouter(loadConfig(), {} as never))

    const response = await request(app.callback())
      .post('/admin/users/user_warehouse_1/sessions/revoke-all')
      .send({})

    expect(response.status).toBe(200)
    expect(authServiceMocks.revokeManagedSessions).toHaveBeenCalledWith(expect.anything(), 'user_admin', 'user_warehouse_1', 'sess_admin')
  })

  it('allows non-admin users to load their own sessions', async () => {
    authState.value = {
      userId: 'user_customer_service_1',
      username: 'customer.1',
      displayName: 'Customer Agent',
      roles: ['customer_service_agent'],
      permissions: ['orders.read'],
      sessionId: 'sess_customer_1',
      accessToken: 'access-token',
      csrfTokenHash: 'csrf-hash',
    }
    const app = createRouteTestApp(createAuthRouter(loadConfig(), {} as never))

    const response = await request(app.callback()).get('/auth/sessions')

    expect(response.status).toBe(200)
    expect(authServiceMocks.getCurrentSessions).toHaveBeenCalledWith(expect.anything(), 'user_customer_service_1', 'sess_customer_1')
  })

  it('exposes OAuth-compatible token and introspection routes', async () => {
    authState.value = {
      userId: 'user_admin',
      username: 'admin',
      displayName: 'Admin User',
      roles: ['administrator'],
      permissions: ['users.manage', 'sessions.read', 'sessions.revoke'],
      sessionId: 'sess_admin',
      accessToken: 'access-token',
      csrfTokenHash: 'csrf-hash',
    }
    const app = createRouteTestApp(createAuthRouter(loadConfig(), {} as never))

    const tokenResponse = await request(app.callback())
      .post('/oauth/token')
      .send({ grant_type: 'password', username: 'admin', password: 'StrongPassword123!' })
    const introspectResponse = await request(app.callback())
      .post('/oauth/introspect')
      .send({ token: 'oauth-access' })

    expect(tokenResponse.status).toBe(200)
    expect(tokenResponse.body.data).toMatchObject({ access_token: 'oauth-access', token_type: 'Bearer' })
    expect(introspectResponse.status).toBe(200)
    expect(introspectResponse.body.data).toMatchObject({ active: true, username: 'admin' })
  })
})
