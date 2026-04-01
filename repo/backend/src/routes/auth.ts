import Router from '@koa/router'
import type { AuthLoginMfaPayload, AuthLoginSuccessPayload, SessionSummary } from '@leaseops/shared'
import type { MfaEnrollmentCompletePayload, MfaEnrollmentStartPayload } from '@leaseops/shared'

import type { AppConfig } from '../config.js'
import type { DatabaseClient } from '../db/client.js'
import { createSuccess } from '../lib/http.js'
import { HttpError } from '../lib/http-error.js'
import { requireAuth, requireCsrf, requireSignedRequest } from '../modules/auth/middleware.js'
import {
  getCurrentSessions,
  getCurrentUser,
  introspectOAuthAccessToken,
  issueOAuthTokenFromPasswordGrant,
  issueOAuthTokenFromRefreshGrant,
  loginWithPassword,
  logoutCurrentSession,
  completeMfaEnrollment,
  resetCurrentUserMfa,
  refreshAccessToken,
  startMfaEnrollment,
  revokeUserSession,
  verifyLoginMfa,
} from '../modules/auth/service.js'

function createServiceContext(config: AppConfig, database: DatabaseClient) {
  return { config, database }
}

export function createAuthRouter(config: AppConfig, database: DatabaseClient): Router {
  const router = new Router()

  router.post('/oauth/token', async (ctx) => {
    const body = (ctx.request.body as {
      grant_type?: string
      username?: string
      password?: string
      refresh_token?: string
    }) ?? {}

    if (body.grant_type === 'password') {
      if (!body.username || !body.password) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'username and password are required for password grant.')
      }

      const payload = await issueOAuthTokenFromPasswordGrant(createServiceContext(config, database), body.username, body.password)
      ctx.body = createSuccess(payload, ctx.state.correlationId)
      return
    }

    if (body.grant_type === 'refresh_token') {
      if (!body.refresh_token) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'refresh_token is required for refresh grant.')
      }

      const payload = await issueOAuthTokenFromRefreshGrant(createServiceContext(config, database), body.refresh_token)
      ctx.body = createSuccess(payload, ctx.state.correlationId)
      return
    }

    throw new HttpError(422, 'VALIDATION_ERROR', 'grant_type must be password or refresh_token.')
  })

  router.post('/oauth/introspect', async (ctx) => {
    const body = (ctx.request.body as { token?: string }) ?? {}

    if (!body.token) {
      throw new HttpError(422, 'VALIDATION_ERROR', 'token is required.')
    }

    const payload = await introspectOAuthAccessToken(createServiceContext(config, database), body.token)
    ctx.body = createSuccess(payload, ctx.state.correlationId)
  })

  router.post('/auth/login', async (ctx) => {
    const body = ctx.request.body as { username?: string; password?: string }

    if (!body?.username || !body?.password) {
      throw new HttpError(422, 'VALIDATION_ERROR', 'Username and password are required.')
    }

    const payload = await loginWithPassword(createServiceContext(config, database), ctx, body.username, body.password)
    ctx.body = createSuccess<AuthLoginSuccessPayload | AuthLoginMfaPayload>(payload, ctx.state.correlationId)
  })

  router.post('/auth/mfa/verify', async (ctx) => {
    const body = ctx.request.body as { mfa_ticket?: string; code?: string }

    if (!body?.mfa_ticket || !body?.code) {
      throw new HttpError(422, 'VALIDATION_ERROR', 'MFA ticket and code are required.')
    }

    const payload = await verifyLoginMfa(createServiceContext(config, database), ctx, body.mfa_ticket, body.code)
    ctx.body = createSuccess<AuthLoginSuccessPayload>(payload, ctx.state.correlationId)
  })

  router.post('/auth/mfa/enrollment/start', requireAuth(config, database), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const payload = await startMfaEnrollment(createServiceContext(config, database), ctx.state.auth!.userId)
    ctx.body = createSuccess<MfaEnrollmentStartPayload>(payload, ctx.state.correlationId)
  })

  router.post('/auth/mfa/reset', requireAuth(config, database), requireCsrf(config, database), requireSignedRequest(config, database), async (ctx) => {
    const payload = await resetCurrentUserMfa(createServiceContext(config, database), ctx.state.auth!.userId)
    ctx.body = createSuccess<MfaEnrollmentStartPayload>(payload, ctx.state.correlationId)
  })

  router.post('/auth/mfa/enrollment/complete', async (ctx) => {
    const body = ctx.request.body as { mfa_ticket?: string; code?: string }

    if (!body?.mfa_ticket || !body?.code) {
      throw new HttpError(422, 'VALIDATION_ERROR', 'MFA ticket and code are required.')
    }

    const payload = await completeMfaEnrollment(createServiceContext(config, database), body.mfa_ticket, body.code)
    ctx.body = createSuccess<MfaEnrollmentCompletePayload>(payload, ctx.state.correlationId)
  })

  router.post('/auth/refresh', requireCsrf(config, database), async (ctx) => {
    const payload = await refreshAccessToken(createServiceContext(config, database), ctx)
    ctx.body = createSuccess<AuthLoginSuccessPayload>(payload, ctx.state.correlationId)
  })

  router.get('/auth/me', requireAuth(config, database), async (ctx) => {
    const payload = await getCurrentUser(createServiceContext(config, database), ctx.state.auth!.userId)
    ctx.body = createSuccess(payload, ctx.state.correlationId)
  })

  router.get(
    '/auth/sessions',
    requireAuth(config, database),
    async (ctx) => {
      const payload = await getCurrentSessions(
        createServiceContext(config, database),
        ctx.state.auth!.userId,
        ctx.state.auth!.sessionId,
      )
      ctx.body = createSuccess<SessionSummary[]>(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/auth/logout',
    requireAuth(config, database),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      await logoutCurrentSession(createServiceContext(config, database), ctx)
      ctx.body = createSuccess({ success: true }, ctx.state.correlationId)
    },
  )

  router.post(
    '/auth/sessions/:sessionId/revoke',
    requireAuth(config, database),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      await revokeUserSession(createServiceContext(config, database), ctx.state.auth, ctx.params.sessionId)
      ctx.body = createSuccess({ success: true }, ctx.state.correlationId)
    },
  )

  return router
}
