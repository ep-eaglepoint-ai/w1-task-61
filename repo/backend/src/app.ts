import cors from '@koa/cors'
import Koa from 'koa'
import bodyParser from 'koa-bodyparser'

import type { AppConfig } from './config.js'
import { createDatabaseClient } from './db/client.js'
import { getCorrelationId } from './lib/correlation.js'
import { createError } from './lib/http.js'
import { HttpError } from './lib/http-error.js'
import { logger } from './lib/logger.js'
import { insertRequestMetric } from './modules/governance/repository.js'
import { securityHeadersMiddleware } from './middleware/security-headers.js'
import { createApiRouter } from './routes/index.js'

export function createApp(config: AppConfig): Koa {
  const app = new Koa()
  const database = createDatabaseClient(config.database)
  const apiRouter = createApiRouter(config, database)

  app.use(async (ctx, next) => {
    const startedAt = Date.now()
    ctx.state.correlationId = getCorrelationId(ctx)
    ctx.set('X-Correlation-Id', ctx.state.correlationId)

    try {
      await next()

      if (ctx.status === 404 && !ctx.body) {
        ctx.status = 404
        ctx.body = createError(
          ctx.state.correlationId,
          'NOT_FOUND',
          'The requested resource was not found.',
          {
            path: ctx.path,
          },
          false,
        )
      }
    } catch (error) {
      if (error instanceof HttpError) {
        logger.warn('Request failed with handled application error.', {
          action: 'request.completed',
          correlation_id: ctx.state.correlationId,
          actor_id: ctx.state.auth?.userId ?? null,
          method: ctx.method,
          path: ctx.path,
          status_code: error.status,
          outcome: 'failure',
          error_code: error.code,
          details: error.details,
        })
        ctx.status = error.status
        ctx.body = createError(
          ctx.state.correlationId,
          error.code,
          error.message,
          error.details,
          error.retriable,
        )
      } else {
        logger.error('Request failed with unexpected error.', {
          action: 'request.completed',
          correlation_id: ctx.state.correlationId,
          actor_id: ctx.state.auth?.userId ?? null,
          method: ctx.method,
          path: ctx.path,
          status_code: 500,
          outcome: 'failure',
          error_code: 'INTERNAL_ERROR',
          details: error instanceof Error ? { message: error.message, name: error.name } : undefined,
        })
        ctx.status = 500
        ctx.body = createError(
          ctx.state.correlationId,
          'INTERNAL_ERROR',
          'An unexpected error occurred.',
          error instanceof Error ? { message: error.message } : undefined,
          true,
        )
      }
    } finally {
      if (ctx.status < 400) {
        logger.info('Request completed.', {
          action: 'request.completed',
          correlation_id: ctx.state.correlationId,
          actor_id: ctx.state.auth?.userId ?? null,
          method: ctx.method,
          path: ctx.path,
          status_code: ctx.status || 200,
          duration_ms: Math.max(Date.now() - startedAt, 0),
          outcome: 'success',
        })
      }

      try {
        await insertRequestMetric(database, {
          method: ctx.method,
          path: ctx.path,
          correlationId: ctx.state.correlationId ?? null,
          actorId: ctx.state.auth?.userId ?? null,
          sessionId: ctx.state.auth?.sessionId ?? null,
          statusCode: ctx.status || 500,
          durationMs: Math.max(Date.now() - startedAt, 0),
        })
      } catch {
        // Ignore metrics write failures so request handling remains primary.
      }
    }
  })

  app.use(securityHeadersMiddleware)
  app.use(
    cors({
      credentials: true,
      origin: (ctx) => ctx.get('Origin') || ctx.origin,
    }),
  )
  app.use(bodyParser())
  app.use(apiRouter.routes())
  app.use(apiRouter.allowedMethods())

  return app
}
