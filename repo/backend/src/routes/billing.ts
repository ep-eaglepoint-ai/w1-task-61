import Router from '@koa/router'
import type {
  BillActionResult,
  BillCreatePayload,
  BillDetail,
  BillSummary,
  BillWaivePayload,
  CollectionPage,
  BillingRunRequest,
  BillingRunSummary,
  BillingScheduleCreatePayload,
  BillingScheduleSummary,
  InvoiceSummary,
  ReceiptSummary,
} from '@leaseops/shared'

import type { AppConfig } from '../config.js'
import type { DatabaseClient } from '../db/client.js'
import { applyCollectionView, matchesAnyText, readQueryNumber, readQueryString, readSortDirection, wantsPagedResponse } from '../lib/collections.js'
import { createSuccess } from '../lib/http.js'
import { HttpError } from '../lib/http-error.js'
import { requireAuth, requireCsrf, requirePermission, requireSignedRequest } from '../modules/auth/middleware.js'
import { billingPermissionKeys } from '../modules/billing/constants.js'
import { runBillingOverride } from '../modules/jobs/service.js'
import {
  createBillingSchedule,
  createDirectBill,
  getBillDetail,
  getBills,
  getBillingRuns,
  getBillingSchedules,
  getInvoice,
  getReceipt,
  issueBill,
  waiveBill,
} from '../modules/billing/service.js'

function createServiceContext(database: DatabaseClient) {
  return { database }
}

export function createBillingRouter(config: AppConfig, database: DatabaseClient): Router {
  const router = new Router()

  router.get('/billing/schedules', requireAuth(config, database), requirePermission(billingPermissionKeys.read), async (ctx) => {
    const payload = await getBillingSchedules(createServiceContext(database), ctx.state.auth!)
    ctx.body = createSuccess<BillingScheduleSummary[]>(payload, ctx.state.correlationId)
  })

  router.post(
    '/billing/schedules',
    requireAuth(config, database),
    requirePermission(billingPermissionKeys.generate),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as BillingScheduleCreatePayload

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Billing schedule payload is required.')
      }

      const payload = await createBillingSchedule(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, body)
      ctx.status = 201
      ctx.body = createSuccess<BillingScheduleSummary[]>(payload, ctx.state.correlationId)
    },
  )

  router.get('/billing/generation-runs', requireAuth(config, database), requirePermission(billingPermissionKeys.read), async (ctx) => {
    const payload = await getBillingRuns(createServiceContext(database))
    ctx.body = createSuccess<BillingRunSummary[]>(payload, ctx.state.correlationId)
  })

  router.post(
    '/billing/generation-runs',
    requireAuth(config, database),
    requirePermission(billingPermissionKeys.generate),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as BillingRunRequest

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Billing run payload is required.')
      }

      const payload = await runBillingOverride({ config, database }, ctx.state.auth!.userId, body.run_type)
      ctx.status = 201
      ctx.body = createSuccess<BillingRunSummary[]>(payload, ctx.state.correlationId)
    },
  )

  router.get('/bills', requireAuth(config, database), requirePermission(billingPermissionKeys.read), async (ctx) => {
    const payload = await getBills(createServiceContext(database), ctx.state.auth!)
    const query = readQueryString(ctx.query.q)
    const status = readQueryString(ctx.query.status)
    const billType = readQueryString(ctx.query.bill_type)
    const customerId = readQueryString(ctx.query.customer_id)
    const orderId = readQueryString(ctx.query.order_id)

    const filtered = payload.filter((bill) => (!status || bill.status === status)
      && (!billType || bill.bill_type === billType)
      && (!customerId || bill.customer_id === customerId)
      && (!orderId || bill.order_id === orderId)
      && matchesAnyText(query, [bill.bill_number, bill.customer_name, bill.order_number]))

    const view = applyCollectionView(filtered, {
      defaultSortBy: 'created_at',
      sortAccessors: {
        balance_minor: (bill) => bill.balance_minor,
        created_at: (bill) => bill.created_at,
        customer_name: (bill) => bill.customer_name,
        due_at: (bill) => bill.due_at,
        status: (bill) => bill.status,
        total_minor: (bill) => bill.total_minor,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })

    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<BillSummary>>(view as CollectionPage<BillSummary>, ctx.state.correlationId)
      : createSuccess<BillSummary[]>(view as BillSummary[], ctx.state.correlationId)
  })

  router.post(
    '/bills',
    requireAuth(config, database),
    requirePermission(billingPermissionKeys.generate),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as BillCreatePayload

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Bill create payload is required.')
      }

      const payload = await createDirectBill(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, body)
      ctx.status = 201
      ctx.body = createSuccess<BillSummary[]>(payload, ctx.state.correlationId)
    },
  )

  router.get('/bills/:billId', requireAuth(config, database), requirePermission(billingPermissionKeys.read), async (ctx) => {
    const payload = await getBillDetail(createServiceContext(database), ctx.state.auth!, ctx.params.billId)
    ctx.body = createSuccess<BillDetail>(payload, ctx.state.correlationId)
  })

  router.post(
    '/bills/:billId/issue',
    requireAuth(config, database),
    requirePermission(billingPermissionKeys.issue),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const payload = await issueBill(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, ctx.params.billId)
      ctx.body = createSuccess<BillActionResult>(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/bills/:billId/waive',
    requireAuth(config, database),
    requirePermission(billingPermissionKeys.waive),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as BillWaivePayload

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Bill waive payload is required.')
      }

      const payload = await waiveBill(createServiceContext(database), ctx.state.auth!.userId, ctx.state.correlationId, ctx.params.billId, body)
      ctx.body = createSuccess<BillActionResult>(payload, ctx.state.correlationId)
    },
  )

  router.get('/invoices/:invoiceId', requireAuth(config, database), requirePermission(billingPermissionKeys.receiptsRead), async (ctx) => {
    const payload = await getInvoice(createServiceContext(database), ctx.state.auth!, ctx.params.invoiceId)
    ctx.body = createSuccess<InvoiceSummary>(payload, ctx.state.correlationId)
  })

  router.get('/receipts/:receiptId', requireAuth(config, database), requirePermission(billingPermissionKeys.receiptsRead), async (ctx) => {
    const payload = await getReceipt(createServiceContext(database), ctx.state.auth!, ctx.params.receiptId)
    ctx.body = createSuccess<ReceiptSummary>(payload, ctx.state.correlationId)
  })

  return router
}
