import type {
  AppRole,
  AuthenticatedUser,
  ManagedSessionSummary,
  MfaEnrollmentCompletePayload,
  MfaEnrollmentStartPayload,
  AuthLoginMfaPayload,
  AuthLoginSuccessPayload,
  SessionSummary,
  UserSummary,
} from '@leaseops/shared'

import type Koa from 'koa'

import type { AppConfig } from '../../config.js'
import type { DatabaseClient } from '../../db/client.js'
import { HttpError } from '../../lib/http-error.js'
import { createOpaqueToken, hashPassword, hashValue, signRequestPayload, verifyPassword } from './crypto.js'
import {
  type UserRecord,
  buildAuthenticatedUser,
  buildUserSummary,
  countRecentFailedAttempts,
  createUser,
  ensureBootstrapAdmin,
  findUserByEmail,
  findSessionById,
  findSessionByRefreshHash,
  findUserById,
  findUserByUsername,
  findUserCredential,
  deleteMfaSecret,
  getMfaSecret,
  getUserPermissions,
  getUserRoles,
  listSessionsForUser,
  listManagedSessions,
  listUsers,
  listPersonaAssignmentsForUser,
  listTagAssignmentsForUser,
  recordLoginAttempt,
  replaceUserAudienceAssignments,
  replaceUserRoles,
  revokeSession,
  revokeAllSessionsForUser,
  setUserRequireMfa,
  storeNonce,
  touchSession,
  updateUserPasswordHash,
  updateUserRecord,
  upsertMfaSecret,
  upsertSession,
} from './repository.js'
import { permissionKeys, refreshCookiePath } from './constants.js'
import { validatePasswordPolicy } from './password-policy.js'
import { createAccessToken, createMfaTicket, inspectAccessToken, verifyAccessToken, verifyMfaTicket } from './tokens.js'
import { createProvisioningUri, createTotpSecret, verifyTotpCode } from './totp.js'

function getExpiresAt(days: number): string {
  const expiresAt = new Date()
  expiresAt.setUTCDate(expiresAt.getUTCDate() + days)
  return expiresAt.toISOString().slice(0, 19).replace('T', ' ')
}

function getDeviceLabel(ctx: Koa.Context): string {
  return ctx.get('user-agent') || 'Unknown device'
}

function getClientIp(ctx: Koa.Context): string | null {
  return ctx.ip || null
}

async function provisionMfaEnrollment(
  context: AuthServiceContext,
  user: UserRecord,
): Promise<MfaEnrollmentStartPayload> {
  const secret = createTotpSecret()
  const recoveryCodes = Array.from({ length: 5 }, () => createOpaqueToken(6).toUpperCase())

  await upsertMfaSecret(context.database, {
    userId: user.id,
    secret: `${secret}|${recoveryCodes.join(',')}`,
    enabled: false,
  })

  return {
    setup_status: 'pending',
    mfa_ticket: await createMfaTicket(context.config, {
      uid: user.id,
      username: user.username,
      type: 'mfa_enroll',
    }),
    secret_base32: secret,
    otpauth_uri: createProvisioningUri(context.config, secret, user.username),
    recovery_codes: recoveryCodes,
  }
}

export interface AuthServiceContext {
  config: AppConfig
  database: DatabaseClient
}

export async function seedBootstrapAdmin(context: AuthServiceContext): Promise<void> {
  validatePasswordPolicy(context.config.bootstrapAdmin.password)
  const passwordHash = await hashPassword(context.config.bootstrapAdmin.password)

  await ensureBootstrapAdmin(context.database, {
    id: 'user_bootstrap_admin',
    username: context.config.bootstrapAdmin.username,
    displayName: context.config.bootstrapAdmin.displayName,
    email: context.config.bootstrapAdmin.email,
    passwordHash,
  })
}

export async function loginWithPassword(
  context: AuthServiceContext,
  ctx: Koa.Context,
  username: string,
  password: string,
): Promise<AuthLoginSuccessPayload | AuthLoginMfaPayload> {
  const normalizedUsername = username.trim().toLowerCase()
  const failedAttempts = await countRecentFailedAttempts(
    context.database,
    normalizedUsername,
    context.config.auth.lockoutWindowMinutes,
  )

  if (failedAttempts >= context.config.auth.lockoutThreshold) {
    throw new HttpError(423, 'ACCOUNT_LOCKED', 'Account is temporarily locked after repeated failed sign-in attempts.', {
      lockout_minutes: context.config.auth.lockoutWindowMinutes,
    })
  }

  const user = await findUserByUsername(context.database, normalizedUsername)

  if (!user) {
    await recordLoginAttempt(context.database, normalizedUsername, false, getClientIp(ctx))
    throw new HttpError(401, 'AUTH_REQUIRED', 'Invalid username or password.')
  }

  const credential = await findUserCredential(context.database, user.id)

  if (!credential || !(await verifyPassword(password, credential.password_hash))) {
    await recordLoginAttempt(context.database, normalizedUsername, false, getClientIp(ctx))
    throw new HttpError(401, 'AUTH_REQUIRED', 'Invalid username or password.')
  }

  if (user.status !== 'active') {
    throw new HttpError(403, 'FORBIDDEN', 'This account is not active.')
  }

  await recordLoginAttempt(context.database, normalizedUsername, true, getClientIp(ctx))

  const mfaSecret = await getMfaSecret(context.database, user.id)

  if (Boolean(user.require_mfa) && mfaSecret?.enabled) {
    return {
      login_status: 'mfa_required',
      mfa_ticket: await createMfaTicket(context.config, {
        uid: user.id,
        username: user.username,
        type: 'mfa',
      }),
    }
  }

  if (Boolean(user.require_mfa) && !mfaSecret?.enabled) {
    const enrollment = await provisionMfaEnrollment(context, user)
    return {
      login_status: 'mfa_enrollment_required',
      mfa_ticket: enrollment.mfa_ticket,
      enrollment: {
        secret_base32: enrollment.secret_base32,
        otpauth_uri: enrollment.otpauth_uri,
        recovery_codes: enrollment.recovery_codes,
      },
    }
  }

  return createAuthenticatedSession(context, ctx, user.id)
}

export async function verifyLoginMfa(
  context: AuthServiceContext,
  ctx: Koa.Context,
  ticket: string,
  code: string,
): Promise<AuthLoginSuccessPayload> {
  const claims = await verifyMfaTicket(context.config, ticket)
  const user = await findUserById(context.database, claims.uid)
  const secret = await getMfaSecret(context.database, claims.uid)

  if (!user || !secret?.enabled) {
    throw new HttpError(404, 'NOT_FOUND', 'MFA configuration was not found.')
  }

  if (!verifyTotpCode(context.config, secret.secret, user.username, code)) {
    throw new HttpError(401, 'AUTH_REQUIRED', 'The provided MFA code is invalid.')
  }

  return createAuthenticatedSession(context, ctx, user.id)
}

export async function startMfaEnrollment(
  context: AuthServiceContext,
  userId: string,
): Promise<MfaEnrollmentStartPayload> {
  const user = await findUserById(context.database, userId)

  if (!user) {
    throw new HttpError(404, 'NOT_FOUND', 'The requested user was not found.')
  }

  return provisionMfaEnrollment(context, user)
}

export async function resetCurrentUserMfa(context: AuthServiceContext, userId: string): Promise<MfaEnrollmentStartPayload> {
  const user = await findUserById(context.database, userId)

  if (!user) {
    throw new HttpError(404, 'NOT_FOUND', 'The requested user was not found.')
  }

  return provisionMfaEnrollment(context, user)
}

export async function completeMfaEnrollment(
  context: AuthServiceContext,
  ticket: string,
  code: string,
): Promise<MfaEnrollmentCompletePayload> {
  const claims = await verifyMfaTicket(context.config, ticket)

  if (claims.type !== 'mfa_enroll') {
    throw new HttpError(409, 'STATE_TRANSITION_BLOCKED', 'This MFA ticket is not valid for enrollment.')
  }

  const user = await findUserById(context.database, claims.uid)
  const secretRecord = await getMfaSecret(context.database, claims.uid)

  if (!user || !secretRecord) {
    throw new HttpError(404, 'NOT_FOUND', 'MFA enrollment state was not found.')
  }

  const [secret, recoveryCodes = ''] = secretRecord.secret.split('|')

  if (!verifyTotpCode(context.config, secret, user.username, code)) {
    throw new HttpError(401, 'AUTH_REQUIRED', 'The provided MFA code is invalid.')
  }

  await upsertMfaSecret(context.database, {
    userId: user.id,
    secret: `${secret}|${recoveryCodes}`,
    enabled: true,
  })
  await setUserRequireMfa(context.database, user.id, true)

  return {
    setup_status: 'enabled',
    recovery_codes: recoveryCodes ? recoveryCodes.split(',') : [],
  }
}

export async function adminResetMfa(context: AuthServiceContext, userId: string): Promise<UserSummary> {
  const user = await findUserById(context.database, userId)

  if (!user) {
    throw new HttpError(404, 'NOT_FOUND', 'The requested user was not found.')
  }

  await deleteMfaSecret(context.database, userId)
  await setUserRequireMfa(context.database, userId, true)

  const updatedUser = await findUserById(context.database, userId)

  if (!updatedUser) {
    throw new HttpError(500, 'INTERNAL_ERROR', 'MFA reset did not complete as expected.', undefined, true)
  }

  return buildUserSummary(context.database, updatedUser)
}

async function createAuthenticatedSession(
  context: AuthServiceContext,
  ctx: Koa.Context,
  userId: string,
): Promise<AuthLoginSuccessPayload> {
  const session = await issueSessionTokens(context, userId, getDeviceLabel(ctx))

  setSessionCookies(context.config, ctx, session.refreshToken, session.csrfToken)

  return {
    login_status: 'authenticated',
    access_token: session.accessToken,
    expires_in_seconds: context.config.auth.accessTokenTtlMinutes * 60,
    csrf_token: session.csrfToken,
    user: session.user,
  }
}

async function issueSessionTokens(
  context: AuthServiceContext,
  userId: string,
  deviceLabel: string,
  existingSessionId?: string,
): Promise<{
  sessionId: string
  user: AuthenticatedUser
  accessToken: string
  refreshToken: string
  csrfToken: string
}> {
  const sessionId = existingSessionId ?? `sess_${crypto.randomUUID()}`
  const refreshToken = createOpaqueToken(48)
  const csrfToken = createOpaqueToken(24)
  const expiresAt = getExpiresAt(context.config.auth.refreshTokenTtlDays)
  const user = await findUserById(context.database, userId)

  if (!user) {
    throw new HttpError(404, 'NOT_FOUND', 'The requested user was not found.')
  }

  await upsertSession(context.database, {
    id: sessionId,
    userId,
    deviceLabel,
    refreshTokenHash: hashValue(refreshToken),
    csrfTokenHash: hashValue(csrfToken),
    expiresAt,
  })

  return {
    sessionId,
    refreshToken,
    csrfToken,
    user: await buildAuthenticatedUser(context.database, user),
    accessToken: await createAccessToken(context.config, {
      uid: userId,
      sid: sessionId,
      type: 'access',
    }),
  }
}

function toOAuthScope(user: AuthenticatedUser): string {
  return Array.from(new Set(user.permissions)).sort().join(' ')
}

export async function issueOAuthTokenFromPasswordGrant(
  context: AuthServiceContext,
  username: string,
  password: string,
): Promise<{
  access_token: string
  refresh_token: string
  token_type: 'Bearer'
  expires_in: number
  scope: string
}> {
  const normalizedUsername = username.trim().toLowerCase()
  const failedAttempts = await countRecentFailedAttempts(
    context.database,
    normalizedUsername,
    context.config.auth.lockoutWindowMinutes,
  )

  if (failedAttempts >= context.config.auth.lockoutThreshold) {
    throw new HttpError(423, 'ACCOUNT_LOCKED', 'Account is temporarily locked after repeated failed sign-in attempts.', {
      lockout_minutes: context.config.auth.lockoutWindowMinutes,
    })
  }

  const user = await findUserByUsername(context.database, normalizedUsername)

  if (!user) {
    await recordLoginAttempt(context.database, normalizedUsername, false, null)
    throw new HttpError(401, 'AUTH_REQUIRED', 'Invalid username or password.')
  }

  const credential = await findUserCredential(context.database, user.id)

  if (!credential || !(await verifyPassword(password, credential.password_hash))) {
    await recordLoginAttempt(context.database, normalizedUsername, false, null)
    throw new HttpError(401, 'AUTH_REQUIRED', 'Invalid username or password.')
  }

  if (user.status !== 'active') {
    throw new HttpError(403, 'FORBIDDEN', 'This account is not active.')
  }

  const mfaSecret = await getMfaSecret(context.database, user.id)

  if (Boolean(user.require_mfa) && mfaSecret?.enabled) {
    throw new HttpError(409, 'MFA_REQUIRED', 'OAuth password grant requires completing MFA through the browser login flow first.')
  }

  if (Boolean(user.require_mfa) && !mfaSecret?.enabled) {
    throw new HttpError(409, 'MFA_ENROLLMENT_REQUIRED', 'OAuth password grant requires completing MFA enrollment through the browser login flow first.')
  }

  await recordLoginAttempt(context.database, normalizedUsername, true, null)

  const session = await issueSessionTokens(context, user.id, 'OAuth password grant')

  return {
    access_token: session.accessToken,
    refresh_token: session.refreshToken,
    token_type: 'Bearer',
    expires_in: context.config.auth.accessTokenTtlMinutes * 60,
    scope: toOAuthScope(session.user),
  }
}

export async function issueOAuthTokenFromRefreshGrant(
  context: AuthServiceContext,
  refreshToken: string,
): Promise<{
  access_token: string
  refresh_token: string
  token_type: 'Bearer'
  expires_in: number
  scope: string
}> {
  const session = await findSessionByRefreshHash(context.database, hashValue(refreshToken))

  if (!session || session.revoked_at) {
    throw new HttpError(401, 'AUTH_REQUIRED', 'Refresh session is invalid.')
  }

  const user = await findUserById(context.database, session.user_id)

  if (!user || user.status !== 'active') {
    throw new HttpError(403, 'FORBIDDEN', 'This account is not active.')
  }

  const issued = await issueSessionTokens(context, user.id, session.device_label, session.id)

  return {
    access_token: issued.accessToken,
    refresh_token: issued.refreshToken,
    token_type: 'Bearer',
    expires_in: context.config.auth.accessTokenTtlMinutes * 60,
    scope: toOAuthScope(issued.user),
  }
}

export async function introspectOAuthAccessToken(
  context: AuthServiceContext,
  token: string,
): Promise<{
  active: boolean
  sub?: string
  username?: string
  scope?: string
  exp?: number | null
  iat?: number | null
  sid?: string
}> {
  try {
    const inspection = await inspectAccessToken(context.config, token)
    const session = await findSessionById(context.database, inspection.sid)
    const user = await findUserById(context.database, inspection.uid)

    if (!session || session.revoked_at || !user || user.status !== 'active') {
      return { active: false }
    }

    const authenticatedUser = await buildAuthenticatedUser(context.database, user)

    return {
      active: true,
      sub: user.id,
      username: user.username,
      scope: toOAuthScope(authenticatedUser),
      exp: inspection.expires_at,
      iat: inspection.issued_at,
      sid: inspection.sid,
    }
  } catch {
    return { active: false }
  }
}

export async function refreshAccessToken(context: AuthServiceContext, ctx: Koa.Context): Promise<AuthLoginSuccessPayload> {
  const refreshToken = ctx.cookies.get(context.config.auth.refreshCookieName)

  if (!refreshToken) {
    throw new HttpError(401, 'AUTH_REQUIRED', 'Refresh session is not available.')
  }

  validateCsrfCookiePair(context, ctx)

  const session = await findSessionByRefreshHash(context.database, hashValue(refreshToken))

  if (!session || session.revoked_at) {
    throw new HttpError(401, 'AUTH_REQUIRED', 'Refresh session is invalid.')
  }

  const csrfValue = ctx.cookies.get(context.config.auth.csrfCookieName)

  if (!csrfValue || hashValue(csrfValue) !== session.csrf_token_hash) {
    throw new HttpError(403, 'CSRF_INVALID', 'CSRF validation failed.')
  }

  const user = await findUserById(context.database, session.user_id)

  if (!user || user.status !== 'active') {
    throw new HttpError(403, 'FORBIDDEN', 'This account is not active.')
  }

  const now = Date.now()
  const lastActivity = new Date(session.last_activity_at).getTime()

  if (now - lastActivity > context.config.auth.idleTimeoutMinutes * 60_000) {
    await revokeSession(context.database, session.id, user.id)
    clearSessionCookies(context.config, ctx)
    throw new HttpError(401, 'AUTH_REQUIRED', 'Session expired due to inactivity.')
  }

  await touchSession(context.database, session.id)

  const authenticatedUser = await buildAuthenticatedUser(context.database, user)
  const accessToken = await createAccessToken(context.config, {
    uid: user.id,
    sid: session.id,
    type: 'access',
  })

  return {
    login_status: 'authenticated',
    access_token: accessToken,
    expires_in_seconds: context.config.auth.accessTokenTtlMinutes * 60,
    csrf_token: ctx.cookies.get(context.config.auth.csrfCookieName) ?? '',
    user: authenticatedUser,
  }
}

export async function getCurrentUser(context: AuthServiceContext, userId: string): Promise<AuthenticatedUser> {
  const user = await findUserById(context.database, userId)

  if (!user) {
    throw new HttpError(404, 'NOT_FOUND', 'The requested user was not found.')
  }

  return buildAuthenticatedUser(context.database, user)
}

export async function getCurrentSessions(
  context: AuthServiceContext,
  userId: string,
  currentSessionId: string,
): Promise<SessionSummary[]> {
  return listSessionsForUser(context.database, userId, currentSessionId)
}

export async function getManagedSessions(
  context: AuthServiceContext,
  currentSessionId: string,
): Promise<ManagedSessionSummary[]> {
  return listManagedSessions(context.database, currentSessionId)
}

export async function revokeUserSession(
  context: AuthServiceContext,
  actor: Koa.DefaultState['auth'],
  sessionId: string,
): Promise<void> {
  const session = await findSessionById(context.database, sessionId)

  if (!session) {
    throw new HttpError(404, 'NOT_FOUND', 'Session was not found.')
  }

  const canRevokeOthers = actor?.permissions.includes(permissionKeys.sessionsRevoke)
  const sameOwner = actor?.userId === session.user_id

  if (!sameOwner && !canRevokeOthers) {
    throw new HttpError(403, 'FORBIDDEN', 'You do not have permission to revoke this session.')
  }

  await revokeSession(context.database, sessionId, actor?.userId ?? 'system')
}

export async function createManagedUser(
  context: AuthServiceContext,
  input: {
    username: string
    displayName: string
    email: string
    password: string
    requireMfa: boolean
    roles: AppRole[]
    tagIds?: string[]
    personaIds?: string[]
  },
): Promise<UserSummary> {
  validatePasswordPolicy(input.password)

  const normalizedUsername = input.username.trim().toLowerCase()
  const normalizedEmail = input.email.trim().toLowerCase()
  const existing = await findUserByUsername(context.database, normalizedUsername)

  if (existing) {
    throw new HttpError(409, 'CONFLICT', 'A user with this username already exists.', {
      field: 'username',
    })
  }

  if (!normalizedEmail.includes('@')) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Email address is invalid.', {
      field: 'email',
    })
  }

  const emailInUse = await findUserByEmail(context.database, normalizedEmail)

  if (emailInUse) {
    throw new HttpError(409, 'CONFLICT', 'A user with this email already exists.', {
      field: 'email',
    })
  }

  if (input.roles.length === 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'At least one role is required.', {
      field: 'roles',
    })
  }

  const passwordHash = await hashPassword(input.password)
  const userId = `user_${crypto.randomUUID()}`

  await createUser(context.database, {
    id: userId,
    username: normalizedUsername,
    displayName: input.displayName.trim(),
    email: normalizedEmail,
    passwordHash,
    requireMfa: input.requireMfa,
    roleNames: input.roles,
    tagIds: input.tagIds,
    personaIds: input.personaIds,
  })

  const user = await findUserById(context.database, userId)

  if (!user) {
    throw new HttpError(500, 'INTERNAL_ERROR', 'User creation did not complete as expected.', undefined, true)
  }

  return buildUserSummary(context.database, user)
}

export async function listManagedUsers(context: AuthServiceContext): Promise<UserSummary[]> {
  return listUsers(context.database)
}

export async function getManagedUserDetail(context: AuthServiceContext, userId: string): Promise<UserSummary> {
  const user = await findUserById(context.database, userId)

  if (!user) {
    throw new HttpError(404, 'NOT_FOUND', 'The requested user was not found.')
  }

  return buildUserSummary(context.database, user)
}

export async function updateManagedUser(
  context: AuthServiceContext,
  userId: string,
  input: {
    displayName?: string
    email?: string
    status?: 'active' | 'disabled'
    requireMfa?: boolean
    roles?: AppRole[]
    tagIds?: string[]
    personaIds?: string[]
    password?: string
  },
): Promise<UserSummary> {
  const user = await findUserById(context.database, userId)

  if (!user) {
    throw new HttpError(404, 'NOT_FOUND', 'The requested user was not found.')
  }

  const nextDisplayName = input.displayName?.trim() ?? user.display_name
  const nextEmail = input.email?.trim().toLowerCase() ?? user.email
  const nextStatus = input.status ?? user.status
  const nextRequireMfa = input.requireMfa ?? Boolean(user.require_mfa)

  if (!nextDisplayName) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Display name is required.', { field: 'display_name' })
  }

  if (!nextEmail.includes('@')) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Email address is invalid.', { field: 'email' })
  }

  const emailOwner = await findUserByEmail(context.database, nextEmail)
  if (emailOwner && emailOwner.id !== userId) {
    throw new HttpError(409, 'CONFLICT', 'A user with this email already exists.', { field: 'email' })
  }

  if (input.password) {
    validatePasswordPolicy(input.password)
  }

  if (input.roles && input.roles.length === 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'At least one role is required.', { field: 'roles' })
  }

  await context.database.transaction(async (tx) => {
    await updateUserRecord(tx as never, {
      userId,
      displayName: nextDisplayName,
      email: nextEmail,
      status: nextStatus,
      requireMfa: nextRequireMfa,
    })

    if (input.password) {
      await updateUserPasswordHash(tx as never, userId, await hashPassword(input.password))
    }

    if (input.roles) {
      await replaceUserRoles(tx as never, userId, input.roles)
    }

    if (input.tagIds || input.personaIds) {
      const currentTagIds = input.tagIds ?? (await listTagAssignmentsForUser(tx as never, userId))
      const currentPersonaIds = input.personaIds ?? (await listPersonaAssignmentsForUser(tx as never, userId))
      await replaceUserAudienceAssignments(tx as never, userId, currentTagIds, currentPersonaIds)
    }
  })

  const updatedUser = await findUserById(context.database, userId)

  if (!updatedUser) {
    throw new HttpError(500, 'INTERNAL_ERROR', 'User update did not complete as expected.', undefined, true)
  }

  return buildUserSummary(context.database, updatedUser)
}

export async function revokeManagedSessions(
  context: AuthServiceContext,
  actorId: string,
  userId: string,
  currentSessionId?: string,
): Promise<{ success: true }> {
  const user = await findUserById(context.database, userId)

  if (!user) {
    throw new HttpError(404, 'NOT_FOUND', 'The requested user was not found.')
  }

  await revokeAllSessionsForUser(context.database, userId, actorId, currentSessionId)
  return { success: true }
}

export function validateCsrfCookiePair(context: AuthServiceContext, ctx: Koa.Context): void {
  const headerValue = ctx.get('X-CSRF-Token')
  const cookieValue = ctx.cookies.get(context.config.auth.csrfCookieName)

  if (!headerValue || !cookieValue || headerValue !== cookieValue) {
    throw new HttpError(403, 'CSRF_INVALID', 'CSRF validation failed.')
  }

  if (ctx.state.auth && hashValue(headerValue) !== ctx.state.auth.csrfTokenHash) {
    throw new HttpError(403, 'CSRF_INVALID', 'CSRF validation failed.')
  }
}

export async function validateSignedRequest(context: AuthServiceContext, ctx: Koa.Context): Promise<void> {
  const authState = ctx.state.auth

  if (!authState) {
    throw new HttpError(401, 'AUTH_REQUIRED', 'Authentication is required.')
  }

  const nonce = ctx.get('X-LeaseOps-Nonce')
  const timestamp = ctx.get('X-LeaseOps-Timestamp')
  const signature = ctx.get('X-LeaseOps-Signature')

  if (!nonce || !timestamp || !signature) {
    throw new HttpError(401, 'REQUEST_SIGNATURE_INVALID', 'Signed request headers are required.')
  }

  const requestTime = Number(timestamp)

  if (Number.isNaN(requestTime)) {
    throw new HttpError(401, 'REQUEST_SIGNATURE_INVALID', 'Request timestamp is invalid.')
  }

  if (Math.abs(Date.now() - requestTime) > context.config.auth.requestSignatureWindowMs) {
    throw new HttpError(409, 'REQUEST_REPLAY_DETECTED', 'Request timestamp is outside the accepted replay window.')
  }

  const expectedSignature = signRequestPayload(
    authState.accessToken,
    ctx.method,
    ctx.path,
    timestamp,
    nonce,
    ctx.request.body,
  )

  if (expectedSignature !== signature) {
    throw new HttpError(401, 'REQUEST_SIGNATURE_INVALID', 'Request signature is invalid.')
  }

  try {
    await storeNonce(context.database, authState.sessionId, nonce)
  } catch {
    throw new HttpError(409, 'REQUEST_REPLAY_DETECTED', 'Duplicate request nonce detected.', {
      nonce,
    })
  }
}

export async function authenticateAccessToken(context: AuthServiceContext, accessToken: string) {
  const claims = await verifyAccessToken(context.config, accessToken)
  const session = await findSessionById(context.database, claims.sid)

  if (!session || session.revoked_at) {
    throw new HttpError(401, 'AUTH_REQUIRED', 'Session is not active.')
  }

  const user = await findUserById(context.database, claims.uid)

  if (!user || user.status !== 'active') {
    throw new HttpError(403, 'FORBIDDEN', 'This account is not active.')
  }

  const now = Date.now()
  const lastActivity = new Date(session.last_activity_at).getTime()

  if (now - lastActivity > context.config.auth.idleTimeoutMinutes * 60_000) {
    await revokeSession(context.database, session.id, user.id)
    throw new HttpError(401, 'AUTH_REQUIRED', 'Session expired due to inactivity.')
  }

  await touchSession(context.database, session.id)

  return {
    userId: user.id,
    username: user.username,
    displayName: user.display_name,
    roles: await getUserRoles(context.database, user.id),
    permissions: await getUserPermissions(context.database, user.id),
    sessionId: session.id,
    accessToken,
    csrfTokenHash: session.csrf_token_hash,
  }
}

function setSessionCookies(config: AppConfig, ctx: Koa.Context, refreshToken: string, csrfToken: string): void {
  ctx.cookies.set(config.auth.refreshCookieName, refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    path: refreshCookiePath,
  })

  ctx.cookies.set(config.auth.csrfCookieName, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure: false,
    path: '/',
  })
}

export function clearSessionCookies(config: AppConfig, ctx: Koa.Context): void {
  ctx.cookies.set(config.auth.refreshCookieName, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    path: refreshCookiePath,
    expires: new Date(0),
  })

  ctx.cookies.set(config.auth.csrfCookieName, '', {
    httpOnly: false,
    sameSite: 'lax',
    secure: false,
    path: '/',
    expires: new Date(0),
  })
}

export async function logoutCurrentSession(context: AuthServiceContext, ctx: Koa.Context): Promise<void> {
  const authState = ctx.state.auth

  if (!authState) {
    throw new HttpError(401, 'AUTH_REQUIRED', 'Authentication is required.')
  }

  await revokeSession(context.database, authState.sessionId, authState.userId)
  clearSessionCookies(context.config, ctx)
}
