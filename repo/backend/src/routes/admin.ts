import Router from '@koa/router'
import type { AppRole, ManagedSessionSummary, UserSummary } from '@leaseops/shared'

import type { AppConfig } from '../config.js'
import type { DatabaseClient } from '../db/client.js'
import { createSuccess } from '../lib/http.js'
import { HttpError } from '../lib/http-error.js'
import { permissionKeys } from '../modules/auth/constants.js'
import { requireAdmin, requireCsrf, requirePermission, requireSignedRequest } from '../modules/auth/middleware.js'
import {
  adminResetMfa,
  createManagedUser,
  getManagedSessions,
  getManagedUserDetail,
  listManagedUsers,
  revokeManagedSessions,
  updateManagedUser,
} from '../modules/auth/service.js'

function createServiceContext(config: AppConfig, database: DatabaseClient) {
  return { config, database }
}

const allowedRoleValues: AppRole[] = [
  'operations_manager',
  'warehouse_clerk',
  'billing_specialist',
  'customer_service_agent',
  'auditor',
]

export function createAdminRouter(config: AppConfig, database: DatabaseClient): Router {
  const router = new Router()

  router.get('/admin/users', ...requireAdmin(config, database), async (ctx) => {
    const payload = await listManagedUsers(createServiceContext(config, database))
    ctx.body = createSuccess<UserSummary[]>(payload, ctx.state.correlationId)
  })

  router.get('/admin/users/:userId', ...requireAdmin(config, database), async (ctx) => {
    const payload = await getManagedUserDetail(createServiceContext(config, database), ctx.params.userId)
    ctx.body = createSuccess<UserSummary>(payload, ctx.state.correlationId)
  })

  router.get('/admin/sessions', ...requireAdmin(config, database), requirePermission(permissionKeys.sessionsRead), async (ctx) => {
    const payload = await getManagedSessions(createServiceContext(config, database), ctx.state.auth!.sessionId)
    ctx.body = createSuccess<ManagedSessionSummary[]>(payload, ctx.state.correlationId)
  })

  router.post(
    '/admin/users',
    ...requireAdmin(config, database),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as {
        username?: string
        display_name?: string
        email?: string
        password?: string
        require_mfa?: boolean
        roles?: AppRole[]
      }

      if (!body?.username || !body?.display_name || !body?.email || !body?.password || !body?.roles?.length) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Username, display name, email, password, and roles are required.')
      }

      if (body.roles.some((role) => !allowedRoleValues.includes(role))) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'One or more role values are invalid.', {
          field: 'roles',
        })
      }

      const payload = await createManagedUser(createServiceContext(config, database), {
        username: body.username,
        displayName: body.display_name,
        email: body.email,
        password: body.password,
        requireMfa: Boolean(body.require_mfa),
        roles: body.roles,
      })

      ctx.status = 201
      ctx.body = createSuccess(payload, ctx.state.correlationId)
    },
  )

  router.patch(
    '/admin/users/:userId',
    ...requireAdmin(config, database),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = (ctx.request.body as {
        display_name?: string
        email?: string
        password?: string
        status?: 'active' | 'disabled'
        require_mfa?: boolean
        roles?: AppRole[]
        tag_ids?: string[]
        persona_ids?: string[]
      }) ?? {}

      if (body.roles && body.roles.some((role) => !allowedRoleValues.includes(role))) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'One or more role values are invalid.', {
          field: 'roles',
        })
      }

      const payload = await updateManagedUser(createServiceContext(config, database), ctx.params.userId, {
        displayName: body.display_name,
        email: body.email,
        password: body.password,
        status: body.status,
        requireMfa: body.require_mfa,
        roles: body.roles,
        tagIds: body.tag_ids,
        personaIds: body.persona_ids,
      })
      ctx.body = createSuccess(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/admin/users/:userId/mfa/reset',
    ...requireAdmin(config, database),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const payload = await adminResetMfa(createServiceContext(config, database), ctx.params.userId)
      ctx.body = createSuccess(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/admin/users/:userId/sessions/revoke-all',
    ...requireAdmin(config, database),
    requirePermission(permissionKeys.sessionsRevoke),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const payload = await revokeManagedSessions(
        createServiceContext(config, database),
        ctx.state.auth!.userId,
        ctx.params.userId,
        ctx.state.auth!.sessionId,
      )
      ctx.body = createSuccess(payload, ctx.state.correlationId)
    },
  )

  return router
}
