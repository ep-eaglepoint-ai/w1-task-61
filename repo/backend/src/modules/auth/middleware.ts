import type Koa from 'koa'

import type { AppConfig } from '../../config.js'
import type { DatabaseClient } from '../../db/client.js'
import { HttpError } from '../../lib/http-error.js'
import { permissionKeys } from './constants.js'
import {
  authenticateAccessToken,
  validateCsrfCookiePair,
  validateSignedRequest,
  type AuthServiceContext,
} from './service.js'

function createContext(config: AppConfig, database: DatabaseClient): AuthServiceContext {
  return { config, database }
}

export function requireAuth(config: AppConfig, database: DatabaseClient) {
  return async (ctx: Koa.Context, next: Koa.Next) => {
    const authorization = ctx.get('Authorization')

    if (!authorization.startsWith('Bearer ')) {
      throw new HttpError(401, 'AUTH_REQUIRED', 'Bearer authentication is required.')
    }

    const accessToken = authorization.slice('Bearer '.length)
    ctx.state.auth = await authenticateAccessToken(createContext(config, database), accessToken)
    await next()
  }
}

export function requirePermission(permissionKey: string) {
  return async (ctx: Koa.Context, next: Koa.Next) => {
    if (!ctx.state.auth?.permissions.includes(permissionKey)) {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have permission to perform this action.', {
        permission: permissionKey,
      })
    }

    await next()
  }
}

export function requireCsrf(config: AppConfig, database: DatabaseClient) {
  return async (ctx: Koa.Context, next: Koa.Next) => {
    validateCsrfCookiePair(createContext(config, database), ctx)
    await next()
  }
}

export function requireSignedRequest(config: AppConfig, database: DatabaseClient) {
  return async (ctx: Koa.Context, next: Koa.Next) => {
    await validateSignedRequest(createContext(config, database), ctx)
    await next()
  }
}

export function requireAdmin(config: AppConfig, database: DatabaseClient) {
  return [requireAuth(config, database), requirePermission(permissionKeys.usersManage)]
}
