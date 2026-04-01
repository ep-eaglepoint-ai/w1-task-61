import Router from '@koa/router'
import type {
  InventoryBalanceSummary,
  InventoryItemSummary,
  InventoryLedgerEntrySummary,
  InventoryMovementPayload,
  InventoryMovementResult,
  InventoryPointInTimeBalanceResult,
  InventoryScanPayload,
  InventoryScanResult,
  InventorySnapshotDetail,
  InventorySnapshotSummary,
  LocationTreeWarehouse,
} from '@leaseops/shared'

import type { AppConfig } from '../config.js'
import type { DatabaseClient } from '../db/client.js'
import { createSuccess } from '../lib/http.js'
import { HttpError } from '../lib/http-error.js'
import { requireAuth, requireCsrf, requirePermission, requireSignedRequest } from '../modules/auth/middleware.js'
import { inventoryPermissionKeys } from '../modules/inventory/constants.js'
import { runInventorySnapshotOverride } from '../modules/jobs/service.js'
import {
  createInventoryMovement,
  getBalances,
  getItems,
  getLedgerHistory,
  getLocationTree,
  getPointInTimeBalance,
  getScopedSnapshots,
  getSnapshotDetail,
  resolveInventoryScan,
} from '../modules/inventory/service.js'

function createServiceContext(database: DatabaseClient) {
  return { database }
}

export function createInventoryRouter(config: AppConfig, database: DatabaseClient): Router {
  const router = new Router()

  router.get(
    '/locations/tree',
    requireAuth(config, database),
    requirePermission(inventoryPermissionKeys.read),
    async (ctx) => {
      const payload = await getLocationTree(createServiceContext(database))
      ctx.body = createSuccess<LocationTreeWarehouse[]>(payload, ctx.state.correlationId)
    },
  )

  router.get(
    '/items',
    requireAuth(config, database),
    requirePermission(inventoryPermissionKeys.read),
    async (ctx) => {
      const payload = await getItems(createServiceContext(database))
      ctx.body = createSuccess<InventoryItemSummary[]>(payload, ctx.state.correlationId)
    },
  )

  router.get(
    '/inventory/balances',
    requireAuth(config, database),
    requirePermission(inventoryPermissionKeys.read),
    async (ctx) => {
      const payload = await getBalances(createServiceContext(database), ctx.state.auth!)
      ctx.body = createSuccess<InventoryBalanceSummary[]>(payload, ctx.state.correlationId)
    },
  )

  router.get(
    '/inventory/ledger',
    requireAuth(config, database),
    requirePermission(inventoryPermissionKeys.historyRead),
    async (ctx) => {
      const payload = await getLedgerHistory(createServiceContext(database), ctx.state.auth!)
      ctx.body = createSuccess<InventoryLedgerEntrySummary[]>(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/inventory/scan',
    requireAuth(config, database),
    requirePermission(inventoryPermissionKeys.read),
    async (ctx) => {
      const body = ctx.request.body as InventoryScanPayload

      if (!body?.scan_input) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'scan_input is required.')
      }

      const payload = await resolveInventoryScan(createServiceContext(database), body.scan_input)
      ctx.body = createSuccess<InventoryScanResult>(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/inventory/movements',
    requireAuth(config, database),
    requirePermission(inventoryPermissionKeys.move),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as InventoryMovementPayload

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Inventory movement payload is required.')
      }

      const payload = await createInventoryMovement(
        createServiceContext(database),
        ctx.state.auth!.userId,
        ctx.state.correlationId,
        body,
      )

      ctx.status = 201
      ctx.body = createSuccess<InventoryMovementResult>(payload, ctx.state.correlationId)
    },
  )

  router.get(
    '/inventory/snapshots',
    requireAuth(config, database),
    requirePermission(inventoryPermissionKeys.snapshotRead),
    async (ctx) => {
      const payload = await getScopedSnapshots(createServiceContext(database), ctx.state.auth!)
      ctx.body = createSuccess<InventorySnapshotSummary[]>(payload, ctx.state.correlationId)
    },
  )

  router.get(
    '/inventory/snapshots/:snapshotId',
    requireAuth(config, database),
    requirePermission(inventoryPermissionKeys.snapshotRead),
    async (ctx) => {
      const payload = await getSnapshotDetail(createServiceContext(database), ctx.state.auth!, ctx.params.snapshotId)
      ctx.body = createSuccess<InventorySnapshotDetail>(payload, ctx.state.correlationId)
    },
  )

  router.get(
    '/inventory/point-in-time-balance',
    requireAuth(config, database),
    requirePermission(inventoryPermissionKeys.snapshotRead),
    async (ctx) => {
      const asOf = String(ctx.query.as_of ?? '').trim()

      if (!asOf) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'as_of is required.')
      }

      const payload = await getPointInTimeBalance(createServiceContext(database), ctx.state.auth!, asOf)
      ctx.body = createSuccess<InventoryPointInTimeBalanceResult[]>(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/inventory/snapshots/run',
    requireAuth(config, database),
    requirePermission(inventoryPermissionKeys.snapshotRead),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const payload = await runInventorySnapshotOverride(
        { config, database },
        ctx.state.auth!.userId,
      )
      ctx.status = 201
      ctx.body = createSuccess<InventorySnapshotSummary>(payload, ctx.state.correlationId)
    },
  )

  return router
}
