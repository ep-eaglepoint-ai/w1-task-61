import Router from '@koa/router'
import type {
  CollectionPage,
  CustomerCreatePayload,
  CustomerContactRevealPayload,
  CustomerContactRevealResult,
  CustomerSummary,
  FulfillmentTicketSummary,
  OrderActionResult,
  OrderCancellationResult,
  OrderCreatePayload,
  OrderDetail,
  OrderPricingSnapshot,
  OrderReschedulePayload,
  OrderSummary,
  OrderTimelineEvent,
  OrderRefundPayload,
} from '@leaseops/shared'

import type { AppConfig } from '../config.js'
import type { DatabaseClient } from '../db/client.js'
import { createSuccess } from '../lib/http.js'
import { applyCollectionView, matchesAnyText, readQueryNumber, readQueryString, readSortDirection, wantsPagedResponse } from '../lib/collections.js'
import { HttpError } from '../lib/http-error.js'
import { requireAuth, requireCsrf, requirePermission, requireSignedRequest } from '../modules/auth/middleware.js'
import { orderPermissionKeys } from '../modules/orders/constants.js'
import {
  cancelOrder,
  createCustomer,
  createFulfillmentTicketForOrder,
  createOrder,
  fulfillOrder,
  getCustomers,
  getOrderDetail,
  getOrders,
  getOrderTimeline,
  markOrderPaid,
  previewOrderPricing,
  revealCustomerContact,
  refundOrder,
  rescheduleOrder,
} from '../modules/orders/service.js'

function createServiceContext(config: AppConfig, database: DatabaseClient) {
  return { config, database }
}

export function createOrdersRouter(config: AppConfig, database: DatabaseClient): Router {
  const router = new Router()

  router.get('/customers', requireAuth(config, database), requirePermission(orderPermissionKeys.read), async (ctx) => {
    const payload = await getCustomers(createServiceContext(config, database), ctx.state.auth!)
    ctx.body = createSuccess<CustomerSummary[]>(payload, ctx.state.correlationId)
  })

  router.post(
    '/customers',
    requireAuth(config, database),
    requirePermission(orderPermissionKeys.create),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as CustomerCreatePayload

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Customer payload is required.')
      }

      const payload = await createCustomer(
        createServiceContext(config, database),
        ctx.state.auth!.userId,
        ctx.state.correlationId,
        body,
      )

      ctx.status = 201
      ctx.body = createSuccess<CustomerSummary>(payload, ctx.state.correlationId)
    },
  )

  router.get('/orders', requireAuth(config, database), requirePermission(orderPermissionKeys.read), async (ctx) => {
    const payload = await getOrders(createServiceContext(config, database), ctx.state.auth!)
    const filtered = payload.filter((order) => {
      const query = readQueryString(ctx.query.q)
      const status = readQueryString(ctx.query.status)
      const paymentStatus = readQueryString(ctx.query.payment_status)
      const customerId = readQueryString(ctx.query.customer_id)

      return (!status || order.status === status)
        && (!paymentStatus || order.payment_status === paymentStatus)
        && (!customerId || order.customer_id === customerId)
        && matchesAnyText(query, [order.order_number, order.customer_name])
    })

    const view = applyCollectionView(filtered, {
      defaultSortBy: 'created_at',
      sortAccessors: {
        created_at: (order) => order.created_at,
        customer_name: (order) => order.customer_name,
        scheduled_start_at: (order) => order.scheduled_start_at,
        status: (order) => order.status,
        total_minor: (order) => order.total_minor,
      },
      page: readQueryNumber(ctx.query.page),
      pageSize: readQueryNumber(ctx.query.page_size),
      sortBy: readQueryString(ctx.query.sort_by),
      sortOrder: readSortDirection(ctx.query.sort_order ?? ctx.query.order),
    })

    ctx.body = wantsPagedResponse(ctx.query)
      ? createSuccess<CollectionPage<OrderSummary>>(view as CollectionPage<OrderSummary>, ctx.state.correlationId)
      : createSuccess<OrderSummary[]>(view as OrderSummary[], ctx.state.correlationId)
  })

  router.post(
    '/orders',
    requireAuth(config, database),
    requirePermission(orderPermissionKeys.create),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as OrderCreatePayload

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Order payload is required.')
      }

      const payload = await createOrder(
        createServiceContext(config, database),
        ctx.state.auth!.userId,
        ctx.state.correlationId,
        body,
      )

      ctx.status = 201
      ctx.body = createSuccess<OrderDetail>(payload, ctx.state.correlationId)
    },
  )

  router.get('/orders/:orderId', requireAuth(config, database), requirePermission(orderPermissionKeys.read), async (ctx) => {
    const payload = await getOrderDetail(createServiceContext(config, database), ctx.state.auth!, ctx.params.orderId)
    ctx.body = createSuccess<OrderDetail>(payload, ctx.state.correlationId)
  })

  router.post(
    '/orders/:orderId/price-preview',
    requireAuth(config, database),
    requirePermission(orderPermissionKeys.read),
    async (ctx) => {
      const payload = await previewOrderPricing(createServiceContext(config, database), ctx.state.auth!, ctx.params.orderId)
      ctx.body = createSuccess<OrderPricingSnapshot>(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/orders/:orderId/mark-paid',
    requireAuth(config, database),
    requirePermission(orderPermissionKeys.edit),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const payload = await markOrderPaid(
        createServiceContext(config, database),
        ctx.state.auth!.userId,
        ctx.state.correlationId,
        ctx.params.orderId,
      )
      ctx.body = createSuccess<OrderActionResult>(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/orders/:orderId/ticket',
    requireAuth(config, database),
    requirePermission(orderPermissionKeys.edit),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const payload = await createFulfillmentTicketForOrder(
        createServiceContext(config, database),
        ctx.state.auth!.userId,
        ctx.state.correlationId,
        ctx.params.orderId,
      )
      ctx.status = 201
      ctx.body = createSuccess<FulfillmentTicketSummary>(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/orders/:orderId/fulfill',
    requireAuth(config, database),
    requirePermission(orderPermissionKeys.fulfill),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const payload = await fulfillOrder(
        createServiceContext(config, database),
        ctx.state.auth!.userId,
        ctx.state.correlationId,
        ctx.params.orderId,
      )
      ctx.body = createSuccess<OrderActionResult>(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/orders/:orderId/reschedule',
    requireAuth(config, database),
    requirePermission(orderPermissionKeys.reschedule),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as OrderReschedulePayload

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Reschedule payload is required.')
      }

      const payload = await rescheduleOrder(
        createServiceContext(config, database),
        ctx.state.auth!.userId,
        ctx.state.correlationId,
        ctx.params.orderId,
        body,
      )
      ctx.body = createSuccess<OrderActionResult>(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/orders/:orderId/cancel',
    requireAuth(config, database),
    requirePermission(orderPermissionKeys.cancel),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = (ctx.request.body as { reason?: string }) ?? {}
      const payload = await cancelOrder(
        createServiceContext(config, database),
        ctx.state.auth!.userId,
        ctx.state.correlationId,
        ctx.params.orderId,
        body.reason ?? '',
      )
      ctx.body = createSuccess<OrderCancellationResult>(payload, ctx.state.correlationId)
    },
  )

  router.post(
    '/orders/:orderId/refund',
    requireAuth(config, database),
    requirePermission(orderPermissionKeys.refund),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as OrderRefundPayload

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Refund payload is required.')
      }

      const payload = await refundOrder(
        createServiceContext(config, database),
        ctx.state.auth!,
        ctx.state.auth!.userId,
        ctx.state.correlationId,
        ctx.params.orderId,
        body,
      )
      ctx.body = createSuccess<OrderActionResult>(payload, ctx.state.correlationId)
    },
  )

  router.get('/orders/:orderId/timeline', requireAuth(config, database), requirePermission(orderPermissionKeys.read), async (ctx) => {
    const payload = await getOrderTimeline(createServiceContext(config, database), ctx.state.auth!, ctx.params.orderId)
    ctx.body = createSuccess<OrderTimelineEvent[]>(payload, ctx.state.correlationId)
  })

  router.post(
    '/orders/:orderId/reveal-contact',
    requireAuth(config, database),
    requirePermission('privacy.read_unmasked'),
    requireCsrf(config, database),
    requireSignedRequest(config, database),
    async (ctx) => {
      const body = ctx.request.body as CustomerContactRevealPayload

      if (!body) {
        throw new HttpError(422, 'VALIDATION_ERROR', 'Reveal payload is required.')
      }

      const payload = await revealCustomerContact(
        createServiceContext(config, database),
        ctx.state.auth!.userId,
        ctx.state.correlationId,
        ctx.params.orderId,
        body.reason,
      )
      ctx.body = createSuccess<CustomerContactRevealResult>(payload, ctx.state.correlationId)
    },
  )

  return router
}
