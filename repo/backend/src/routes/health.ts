import Router from '@koa/router'
import type { HealthPayload } from '@leaseops/shared'

import type { AppConfig } from '../config.js'
import type { DatabaseClient } from '../db/client.js'
import { createSuccess } from '../lib/http.js'

export function createHealthRouter(config: AppConfig, database: DatabaseClient): Router {
  const router = new Router()

  router.get('/health', async (ctx) => {
    const databaseHealth = await database.ping()

    const payload: HealthPayload = {
      status: 'ok',
      service: config.appName,
      environment: config.environment,
      version: config.version,
      checks: {
        database: databaseHealth.database,
        migrations_applied: databaseHealth.migrationsApplied,
      },
    }

    ctx.body = createSuccess(payload, ctx.state.correlationId)
  })

  return router
}
