import Router from '@koa/router'

import type { AppConfig } from '../config.js'
import type { DatabaseClient } from '../db/client.js'
import { createAdminRouter } from './admin.js'
import { createAuthRouter } from './auth.js'
import { createBillingRouter } from './billing.js'
import { createGovernanceRouter } from './governance.js'
import { createHealthRouter } from './health.js'
import { createInventoryRouter } from './inventory.js'
import { createOperationsRouter } from './operations.js'
import { createOrdersRouter } from './orders.js'
import { createPaymentsRouter } from './payments.js'
import { createSystemRouter } from './system.js'

export function createApiRouter(config: AppConfig, database: DatabaseClient): Router {
  const router = new Router({
    prefix: config.apiBasePath,
  })
  const authRouter = createAuthRouter(config, database)
  const adminRouter = createAdminRouter(config, database)
  const billingRouter = createBillingRouter(config, database)
  const governanceRouter = createGovernanceRouter(config, database)
  const healthRouter = createHealthRouter(config, database)
  const inventoryRouter = createInventoryRouter(config, database)
  const operationsRouter = createOperationsRouter(config, database)
  const ordersRouter = createOrdersRouter(config, database)
  const paymentsRouter = createPaymentsRouter(config, database)
  const systemRouter = createSystemRouter(config)

  router.use(authRouter.routes())
  router.use(authRouter.allowedMethods())
  router.use(adminRouter.routes())
  router.use(adminRouter.allowedMethods())
  router.use(billingRouter.routes())
  router.use(billingRouter.allowedMethods())
  router.use(governanceRouter.routes())
  router.use(governanceRouter.allowedMethods())
  router.use(inventoryRouter.routes())
  router.use(inventoryRouter.allowedMethods())
  router.use(operationsRouter.routes())
  router.use(operationsRouter.allowedMethods())
  router.use(ordersRouter.routes())
  router.use(ordersRouter.allowedMethods())
  router.use(paymentsRouter.routes())
  router.use(paymentsRouter.allowedMethods())
  router.use(healthRouter.routes())
  router.use(healthRouter.allowedMethods())
  router.use(systemRouter.routes())
  router.use(systemRouter.allowedMethods())

  return router
}
