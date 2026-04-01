import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AuthLoginMfaPayload } from '@leaseops/shared'

const repositoryMocks = vi.hoisted(() => ({
  buildAuthenticatedUser: vi.fn(),
  buildUserSummary: vi.fn(),
  countRecentFailedAttempts: vi.fn(),
  createUser: vi.fn(),
  deleteMfaSecret: vi.fn(),
  ensureBootstrapAdmin: vi.fn(),
  findSessionById: vi.fn(),
  findSessionByRefreshHash: vi.fn(),
  findUserByEmail: vi.fn(),
  findUserById: vi.fn(),
  findUserByUsername: vi.fn(),
  findUserCredential: vi.fn(),
  getMfaSecret: vi.fn(),
  getUserPermissions: vi.fn(),
  getUserRoles: vi.fn(),
  listPersonaAssignmentsForUser: vi.fn(),
  listSessionsForUser: vi.fn(),
  listTagAssignmentsForUser: vi.fn(),
  listUsers: vi.fn(),
  recordLoginAttempt: vi.fn(),
  replaceUserAudienceAssignments: vi.fn(),
  replaceUserRoles: vi.fn(),
  revokeSession: vi.fn(),
  revokeAllSessionsForUser: vi.fn(),
  setUserRequireMfa: vi.fn(),
  storeNonce: vi.fn(),
  touchSession: vi.fn(),
  updateUserPasswordHash: vi.fn(),
  updateUserRecord: vi.fn(),
  upsertMfaSecret: vi.fn(),
  upsertSession: vi.fn(),
}))

const cryptoMocks = vi.hoisted(() => {
  let opaqueCounter = 0

  return {
    createOpaqueToken: vi.fn(() => `opaque${++opaqueCounter}`),
    hashPassword: vi.fn(),
    hashValue: vi.fn(() => 'hashed-value'),
    signRequestPayload: vi.fn(),
    verifyPassword: vi.fn(),
  }
})

const tokenMocks = vi.hoisted(() => ({
  createAccessToken: vi.fn(),
  createMfaTicket: vi.fn(),
  inspectAccessToken: vi.fn(),
  verifyAccessToken: vi.fn(),
  verifyMfaTicket: vi.fn(),
}))

const totpMocks = vi.hoisted(() => ({
  createProvisioningUri: vi.fn(),
  createTotpSecret: vi.fn(),
  verifyTotpCode: vi.fn(),
}))

vi.mock('../src/modules/auth/repository.js', () => repositoryMocks)
vi.mock('../src/modules/auth/crypto.js', () => cryptoMocks)
vi.mock('../src/modules/auth/tokens.js', () => tokenMocks)
vi.mock('../src/modules/auth/totp.js', () => totpMocks)

import { loadConfig } from '../src/config.js'
import {
  authenticateAccessToken,
  adminResetMfa,
  completeMfaEnrollment,
  loginWithPassword,
  refreshAccessToken,
  seedBootstrapAdmin,
  resetCurrentUserMfa,
} from '../src/modules/auth/service.js'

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

const config = loadConfig()
const database = {
  execute: vi.fn(),
  query: vi.fn(),
  transaction: vi.fn(),
} as never

function createLoginContext() {
  return {
    config,
    database,
  }
}

function createKoaContext() {
  const ctx: any = {
    ip: '127.0.0.1',
    get: vi.fn((header: string) => (header.toLowerCase() === 'user-agent' ? 'Vitest Browser' : '')),
    cookies: {
      get: vi.fn(),
      set: vi.fn(),
    },
    request: {
      body: {},
    },
    state: {},
  }

  return ctx
}

describe('auth service MFA lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    repositoryMocks.countRecentFailedAttempts.mockResolvedValue(0)
    repositoryMocks.findUserByUsername.mockResolvedValue({
      id: 'user_1',
      username: 'admin',
      display_name: 'Admin User',
      email: 'admin@leaseops.local',
      status: 'active',
      require_mfa: 1,
    })
    repositoryMocks.findUserCredential.mockResolvedValue({ user_id: 'user_1', password_hash: 'hash' })
    repositoryMocks.findUserById.mockResolvedValue({
      id: 'user_1',
      username: 'admin',
      display_name: 'Admin User',
      email: 'admin@leaseops.local',
      status: 'active',
      require_mfa: 1,
    })
    repositoryMocks.getUserRoles.mockResolvedValue(['administrator'])
    repositoryMocks.buildUserSummary.mockResolvedValue({
      id: 'user_1',
      username: 'admin',
      display_name: 'Admin User',
      email: 'admin@leaseops.local',
      status: 'active',
      require_mfa: true,
      mfa_enrolled: false,
      roles: ['administrator'],
      tag_ids: [],
      persona_ids: [],
    })
    repositoryMocks.getMfaSecret.mockResolvedValue(null)
    cryptoMocks.verifyPassword.mockResolvedValue(true)
    tokenMocks.createMfaTicket.mockResolvedValue('mfa_ticket_1')
    totpMocks.createTotpSecret.mockReturnValue('BASE32SECRET')
    totpMocks.createProvisioningUri.mockReturnValue('otpauth://leaseops/admin')
    totpMocks.verifyTotpCode.mockReturnValue(true)
  })

  it('returns enrollment setup when a required-MFA user has no active secret', async () => {
    const result = await loginWithPassword(createLoginContext(), createKoaContext() as never, 'admin', 'StrongPassword123!') as AuthLoginMfaPayload

    expect(result).toEqual({
      login_status: 'mfa_enrollment_required',
      mfa_ticket: 'mfa_ticket_1',
      enrollment: expect.objectContaining({
        secret_base32: 'BASE32SECRET',
        otpauth_uri: 'otpauth://leaseops/admin',
        recovery_codes: expect.any(Array),
      }),
    })
    expect(result.enrollment?.recovery_codes).toHaveLength(5)
    expect(repositoryMocks.upsertMfaSecret).toHaveBeenCalledWith(database, expect.objectContaining({
      userId: 'user_1',
      enabled: false,
    }))
  })

  it('completes enrollment, enables MFA, and preserves recovery codes', async () => {
    tokenMocks.verifyMfaTicket.mockResolvedValue({ uid: 'user_1', username: 'admin', type: 'mfa_enroll' })
    repositoryMocks.getMfaSecret.mockResolvedValue({ user_id: 'user_1', secret: 'BASE32SECRET|CODE1,CODE2', enabled: 0 })

    const result = await completeMfaEnrollment(createLoginContext(), 'mfa_ticket_1', '123456')

    expect(totpMocks.verifyTotpCode).toHaveBeenCalledWith(config, 'BASE32SECRET', 'admin', '123456')
    expect(repositoryMocks.upsertMfaSecret).toHaveBeenCalledWith(database, {
      userId: 'user_1',
      secret: 'BASE32SECRET|CODE1,CODE2',
      enabled: true,
    })
    expect(repositoryMocks.setUserRequireMfa).toHaveBeenCalledWith(database, 'user_1', true)
    expect(result).toEqual({
      setup_status: 'enabled',
      recovery_codes: ['CODE1', 'CODE2'],
    })
  })

  it('rotates the current user MFA secret into a fresh pending enrollment', async () => {
    const result = await resetCurrentUserMfa(createLoginContext(), 'user_1')

    expect(result).toMatchObject({
      setup_status: 'pending',
      mfa_ticket: 'mfa_ticket_1',
      secret_base32: 'BASE32SECRET',
      otpauth_uri: 'otpauth://leaseops/admin',
      recovery_codes: expect.any(Array),
    })
    expect(result.recovery_codes).toHaveLength(5)
    expect(repositoryMocks.upsertMfaSecret).toHaveBeenCalledWith(database, expect.objectContaining({ enabled: false }))
  })

  it('locks the account after the configured failed-attempt threshold is reached', async () => {
    repositoryMocks.countRecentFailedAttempts.mockResolvedValue(config.auth.lockoutThreshold)

    await expect(loginWithPassword(createLoginContext(), createKoaContext() as never, 'admin', 'StrongPassword123!')).rejects.toMatchObject({
      status: 423,
      code: 'ACCOUNT_LOCKED',
    })
  })

  it('expires refresh sessions that sit idle past the inactivity timeout', async () => {
    repositoryMocks.findSessionByRefreshHash.mockResolvedValue({
      id: 'sess_idle',
      user_id: 'user_1',
      device_label: 'Vitest Browser',
      refresh_token_hash: 'hashed-value',
      csrf_token_hash: 'hashed-value',
      last_activity_at: '2026-03-20T11:00:00.000Z',
      expires_at: '2026-03-22T11:00:00.000Z',
      revoked_at: null,
    })
    const ctx = createKoaContext()
    ctx.get = vi.fn((header: string) => (header === 'X-CSRF-Token' ? 'csrf-token' : ''))
    ctx.cookies.get = vi.fn((name: string) => {
      if (name === config.auth.refreshCookieName) return 'refresh-token'
      if (name === config.auth.csrfCookieName) return 'csrf-token'
      return ''
    })
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-20T11:31:00.000Z'))

    await expect(refreshAccessToken(createLoginContext(), ctx as never)).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_REQUIRED',
      message: 'Session expired due to inactivity.',
    })

    expect(repositoryMocks.revokeSession).toHaveBeenCalledWith(database, 'sess_idle', 'user_1')
    vi.useRealTimers()
  })

  it('expires bearer-token sessions that sit idle past the inactivity timeout', async () => {
    tokenMocks.verifyAccessToken.mockResolvedValue({ uid: 'user_1', sid: 'sess_idle', type: 'access' })
    repositoryMocks.findSessionById.mockResolvedValue({
      id: 'sess_idle',
      user_id: 'user_1',
      device_label: 'Vitest Browser',
      refresh_token_hash: 'hashed-value',
      csrf_token_hash: 'hashed-value',
      last_activity_at: '2026-03-20T11:00:00.000Z',
      expires_at: '2026-03-22T11:00:00.000Z',
      revoked_at: null,
    })
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-20T11:31:00.000Z'))

    await expect(authenticateAccessToken(createLoginContext(), 'access-token')).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_REQUIRED',
      message: 'Session expired due to inactivity.',
    })

    expect(repositoryMocks.revokeSession).toHaveBeenCalledWith(database, 'sess_idle', 'user_1')
    vi.useRealTimers()
  })

  it('admin MFA reset clears enrollment but keeps MFA required for next sign-in', async () => {
    repositoryMocks.getMfaSecret.mockResolvedValueOnce(null)

    const result = await adminResetMfa(createLoginContext(), 'user_1')

    expect(repositoryMocks.deleteMfaSecret).toHaveBeenCalledWith(database, 'user_1')
    expect(repositoryMocks.setUserRequireMfa).toHaveBeenCalledWith(database, 'user_1', true)
    expect(result).toEqual({
      id: 'user_1',
      username: 'admin',
      display_name: 'Admin User',
      email: 'admin@leaseops.local',
      status: 'active',
      require_mfa: true,
      mfa_enrolled: false,
      roles: ['administrator'],
      tag_ids: [],
      persona_ids: [],
    })
  })

  it('rejects weak bootstrap administrator passwords before seeding', async () => {
    const weakConfig = {
      ...config,
      bootstrapAdmin: {
        ...config.bootstrapAdmin,
        password: 'weak-pass',
      },
    }

    await expect(seedBootstrapAdmin({ config: weakConfig, database })).rejects.toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
    })
    expect(cryptoMocks.hashPassword).not.toHaveBeenCalled()
  })
})
