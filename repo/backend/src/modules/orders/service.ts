import type {
  AuthenticatedUser,
  CustomerCreatePayload,
  CustomerContactRevealResult,
  CustomerSummary,
  FulfillmentTicketSummary,
  OrderActionResult,
  OrderCancellationResult,
  OrderCreatePayload,
  OrderDetail,
  OrderPricingLine,
  OrderPricingSnapshot,
  OrderReschedulePayload,
  OrderSummary,
  OrderTimelineEvent,
  OrderRefundPayload,
} from '@leaseops/shared'

import type { AppConfig } from '../../config.js'
import type { DatabaseClient, DatabaseExecutor } from '../../db/client.js'
import { HttpError } from '../../lib/http-error.js'
import { decryptSensitiveValue, encryptSensitiveValue, maskEmail, maskPhone } from '../../lib/sensitive.js'
import { assertOrderReadScope, assertRefundScope, filterCustomersForActor, filterOrdersForActor, type ScopeActor } from '../auth/access-scope.js'
import { writeAuditLog, writePrivacyAccessLog } from '../audit/service.js'
import { commitInventoryMovement } from '../inventory/service.js'
import { orderPaymentStatuses, ordersPolicy, orderStatuses, ticketStatuses } from './constants.js'
import {
  buildOrderDetail,
  createCustomerRecord,
  createOrderLines,
  createOrderRecord,
  findCustomerById,
  findLatestCancellationRecord,
  findLatestTicketByOrderId,
  findOrderById,
  insertCancellationRecord,
  insertFulfillmentTicket,
  insertInventoryAllocations,
  insertPricingSnapshot,
  insertRefundRequest,
  insertRescheduleRecord,
  insertTimelineEntry,
  listAvailableStockForItem,
  listCustomerRecords,
  listOrderLines,
  listOrderSummaryRecords,
  listRefundRequests,
  listRentableItems,
  listTicketAllocations,
  listTimeline,
  toCustomerSummary,
  toOrderSummary,
  updateAllocationStatus,
  updateFulfillmentTicket,
  updateOrderAmountsAndSchedule,
  updateOrderLinesForRentalDays,
  updateOrderState,
  type ItemRateRecord,
  type OrderRecord,
} from './repository.js'

export interface OrdersServiceContext {
  config: AppConfig
  database: DatabaseClient
  now?: () => Date
}

function getNow(context: OrdersServiceContext): Date {
  return context.now ? context.now() : new Date()
}

function toIsoTimestamp(value: string, fieldName: string): string {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    throw new HttpError(422, 'VALIDATION_ERROR', `${fieldName} must be a valid ISO timestamp.`)
  }

  return date.toISOString()
}

function toDatabaseTimestamp(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  return date.toISOString().slice(0, 19).replace('T', ' ')
}

function assertDateRange(startAt: string, endAt: string): void {
  if (new Date(endAt).getTime() <= new Date(startAt).getTime()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Scheduled end must be later than the scheduled start.')
  }
}

function calculateRentalDays(startAt: string, endAt: string): number {
  const durationMs = new Date(endAt).getTime() - new Date(startAt).getTime()
  return Math.max(1, Math.ceil(durationMs / 86_400_000))
}

function buildPolicySnapshot() {
  return {
    tax_rate_percent: ordersPolicy.taxRatePercent,
    reschedule_cutoff_hours: ordersPolicy.rescheduleCutoffHours,
    cancellation_free_window_minutes: ordersPolicy.cancellationFreeWindowMinutes,
    cancellation_fee_percent: ordersPolicy.cancellationFeePercent,
    cancellation_fee_cap_minor: ordersPolicy.cancellationFeeCapMinor,
  }
}

function buildPricingLines(lines: Array<{ itemId: string; quantity: number }>, items: ItemRateRecord[], rentalDays: number): OrderPricingLine[] {
  return lines.map((line) => {
    const item = items.find((entry) => entry.id === line.itemId)

    if (!item) {
      throw new HttpError(404, 'NOT_FOUND', `Inventory item ${line.itemId} was not found.`)
    }

    return {
      item_id: item.id,
      item_name: item.name,
      quantity: line.quantity,
      unit_rate_minor: Number(item.daily_rate_minor),
      rental_days: rentalDays,
      line_total_minor: Number(item.daily_rate_minor) * line.quantity * rentalDays,
    }
  })
}

function summarizePricing(lines: OrderPricingLine[]): Pick<OrderPricingSnapshot, 'subtotal_minor' | 'tax_minor' | 'total_minor'> {
  const subtotalMinor = lines.reduce((total, line) => total + line.line_total_minor, 0)
  const taxMinor = Math.round((subtotalMinor * ordersPolicy.taxRatePercent) / 100)

  return {
    subtotal_minor: subtotalMinor,
    tax_minor: taxMinor,
    total_minor: subtotalMinor + taxMinor,
  }
}

function calculateCancellationFee(totalMinor: number, createdAt: string, now: Date): number {
  const elapsedMinutes = (now.getTime() - new Date(createdAt).getTime()) / 60_000

  if (elapsedMinutes <= ordersPolicy.cancellationFreeWindowMinutes) {
    return 0
  }

  return Math.min(
    Math.round((totalMinor * ordersPolicy.cancellationFeePercent) / 100),
    ordersPolicy.cancellationFeeCapMinor,
  )
}

function assertRescheduleWindow(order: OrderRecord, now: Date): void {
  const cutoffMs = ordersPolicy.rescheduleCutoffHours * 60 * 60 * 1000
  const delta = new Date(order.scheduled_start_at).getTime() - now.getTime()

  if (delta < cutoffMs) {
    throw new HttpError(409, 'RESCHEDULE_WINDOW_CLOSED', 'Orders cannot be rescheduled within 24 hours of the scheduled start.')
  }
}

function createNumber(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`
}

async function getExistingOrderOrThrow(database: DatabaseExecutor, orderId: string): Promise<OrderRecord> {
  const order = await findOrderById(database, orderId)

  if (!order || !orderStatuses.includes(order.status)) {
    throw new HttpError(404, 'NOT_FOUND', 'Order was not found.')
  }

  return order
}

async function buildDetailOrThrow(database: DatabaseExecutor, orderId: string): Promise<OrderDetail> {
  const order = await getExistingOrderOrThrow(database, orderId)
  const detail = await buildOrderDetail(database, order)

  if (!detail) {
    throw new HttpError(500, 'INTERNAL_ERROR', 'Order detail projection is unavailable.', undefined, true)
  }

  return detail
}

function toScopeActor(actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor): ScopeActor {
  return 'userId' in actor
    ? actor
    : {
        userId: actor.id,
        roles: actor.roles,
      }
}

async function appendTimeline(
  database: DatabaseExecutor,
  actorId: string,
  orderId: string,
  eventType: string,
  summary: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  await insertTimelineEntry(database, {
    id: `timeline_${crypto.randomUUID()}`,
    orderId,
    eventType,
    summary,
    actorId,
    metadataJson: metadata ? JSON.stringify(metadata) : null,
  })
}

function toActionResult(order: OrderRecord | { id: string; status: OrderActionResult['status']; payment_status: OrderActionResult['payment_status'] }): OrderActionResult {
  return {
    order_id: order.id,
    status: order.status,
    payment_status: order.payment_status,
  }
}

async function createPersistedSnapshot(
  database: DatabaseExecutor,
  actorId: string,
  orderId: string,
  lines: OrderPricingLine[],
): Promise<OrderPricingSnapshot> {
  const totals = summarizePricing(lines)
  const snapshotId = `pricing_${crypto.randomUUID()}`
  const createdAt = new Date().toISOString()
  const policy = buildPolicySnapshot()

  await insertPricingSnapshot(database, {
    id: snapshotId,
    orderId,
    subtotalMinor: totals.subtotal_minor,
    taxMinor: totals.tax_minor,
    totalMinor: totals.total_minor,
    currencyCode: ordersPolicy.currency,
    pricingJson: JSON.stringify(lines),
    policyJson: JSON.stringify(policy),
    createdBy: actorId,
  })

  return {
    id: snapshotId,
    subtotal_minor: totals.subtotal_minor,
    tax_minor: totals.tax_minor,
    total_minor: totals.total_minor,
    currency: ordersPolicy.currency,
    lines,
    policy,
    created_at: createdAt,
  }
}

export async function getCustomers(context: OrdersServiceContext, actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor): Promise<CustomerSummary[]> {
  const scopeActor = toScopeActor(actor)
  const [customers, orders] = await Promise.all([
    listCustomerRecords(context.database),
    listOrderSummaryRecords(context.database),
  ])
  return filterCustomersForActor(scopeActor, customers, orders).map((customer) => toCustomerSummary(customer))
}

export async function createCustomer(
  context: OrdersServiceContext,
  actorId: string,
  correlationId: string,
  payload: CustomerCreatePayload,
): Promise<CustomerSummary> {
  const displayName = payload.display_name.trim()
  const email = payload.email?.trim() ?? ''
  const phone = payload.phone?.trim() ?? ''
  const notes = payload.notes?.trim() || null
  const companyName = payload.company_name?.trim() || null

  if (!displayName) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Display name is required.')
  }

  if (!email && !phone) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'At least one customer contact method is required.')
  }

  const customerId = `customer_${crypto.randomUUID()}`
  const customerNumber = createNumber('CUS')
  const emailMasked = email ? maskEmail(email) : null
  const phoneMasked = phone ? maskPhone(phone) : null

  await context.database.transaction(async (tx) => {
    await createCustomerRecord(tx, {
      id: customerId,
      customerNumber,
      displayName,
      companyName,
      emailEncrypted: email ? encryptSensitiveValue(context.config.privacy.fieldEncryptionKey, email) : null,
      emailMasked,
      phoneEncrypted: phone ? encryptSensitiveValue(context.config.privacy.fieldEncryptionKey, phone) : null,
      phoneMasked,
      notes,
      createdBy: actorId,
    })

    await writeAuditLog(tx, {
      eventType: 'customer.created',
      action: 'customer.create',
      actorId,
      resourceType: 'customer',
      resourceId: customerId,
      summary: `Created customer ${displayName}.`,
      correlationId,
      metadata: {
        customer_number: customerNumber,
      },
    })
  })

  const customer = await findCustomerById(context.database, customerId)

  if (!customer) {
    throw new HttpError(500, 'INTERNAL_ERROR', 'Customer was not created as expected.', undefined, true)
  }

  return toCustomerSummary(customer)
}

export async function getOrders(context: OrdersServiceContext, actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor): Promise<OrderSummary[]> {
  return filterOrdersForActor(toScopeActor(actor), await listOrderSummaryRecords(context.database)).map((order) => toOrderSummary(order))
}

export async function getOrderDetail(context: OrdersServiceContext, actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor, orderId: string): Promise<OrderDetail> {
  const order = await getExistingOrderOrThrow(context.database, orderId)
  assertOrderReadScope(toScopeActor(actor), order)
  return buildDetailOrThrow(context.database, orderId)
}

export async function previewOrderPricing(
  context: OrdersServiceContext,
  actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor,
  orderId: string,
): Promise<OrderPricingSnapshot> {
  const order = await getExistingOrderOrThrow(context.database, orderId)
  assertOrderReadScope(toScopeActor(actor), order)
  const lines = await listOrderLines(context.database, orderId)

  if (lines.length === 0) {
    throw new HttpError(409, 'CONFLICT', 'Order has no priced lines to preview.')
  }

  const pricingLines = lines.map((line) => ({
    item_id: line.item_id,
    item_name: line.item_name,
    quantity: Number(line.quantity),
    unit_rate_minor: Number(line.unit_rate_minor),
    rental_days: Number(line.rental_days),
    line_total_minor: Number(line.line_total_minor),
  }))
  const totals = summarizePricing(pricingLines)

  return {
    id: `preview_${crypto.randomUUID()}`,
    subtotal_minor: totals.subtotal_minor,
    tax_minor: totals.tax_minor,
    total_minor: totals.total_minor,
    currency: order.currency_code,
    lines: pricingLines,
    policy: buildPolicySnapshot(),
    created_at: new Date().toISOString(),
  }
}

export async function createOrder(
  context: OrdersServiceContext,
  actorId: string,
  correlationId: string,
  payload: OrderCreatePayload,
): Promise<OrderDetail> {
  if (!payload.customer_id || payload.lines.length === 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Customer and at least one order line are required.')
  }

  const scheduledStartAt = toIsoTimestamp(payload.scheduled_start_at, 'scheduled_start_at')
  const scheduledEndAt = toIsoTimestamp(payload.scheduled_end_at, 'scheduled_end_at')
  const scheduledStartAtDb = toDatabaseTimestamp(scheduledStartAt)
  const scheduledEndAtDb = toDatabaseTimestamp(scheduledEndAt)
  assertDateRange(scheduledStartAt, scheduledEndAt)

  const normalizedLines = payload.lines.map((line) => ({
    itemId: line.item_id,
    quantity: Number(line.quantity),
  }))

  if (normalizedLines.some((line) => !line.itemId || Number.isNaN(line.quantity) || line.quantity <= 0)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Each order line requires an item and a quantity greater than zero.')
  }

  const customer = await findCustomerById(context.database, payload.customer_id)

  if (!customer) {
    throw new HttpError(404, 'NOT_FOUND', 'Customer was not found.')
  }

  const itemRecords = await listRentableItems(
    context.database,
    Array.from(new Set(normalizedLines.map((line) => line.itemId))),
  )
  const rentalDays = calculateRentalDays(scheduledStartAt, scheduledEndAt)
  const pricingLines = buildPricingLines(normalizedLines, itemRecords, rentalDays)
  const totals = summarizePricing(pricingLines)
  const orderId = `order_${crypto.randomUUID()}`
  const orderNumber = createNumber('ORD')

  await context.database.transaction(async (tx) => {
    await createOrderRecord(tx, {
      id: orderId,
      orderNumber,
      customerId: payload.customer_id,
      status: 'awaiting_payment',
      paymentStatus: 'unpaid',
      scheduledStartAt: scheduledStartAtDb,
      scheduledEndAt: scheduledEndAtDb,
      notes: payload.notes?.trim() || null,
      currencyCode: ordersPolicy.currency,
      subtotalMinor: totals.subtotal_minor,
      taxMinor: totals.tax_minor,
      totalMinor: totals.total_minor,
      createdBy: actorId,
    })

    await createOrderLines(
      tx,
      pricingLines.map((line) => ({
        orderId,
        itemId: line.item_id,
        quantity: line.quantity,
        unitRateMinor: line.unit_rate_minor,
        rentalDays: line.rental_days,
        lineTotalMinor: line.line_total_minor,
        description: null,
      })),
    )

    await createPersistedSnapshot(tx, actorId, orderId, pricingLines)
    await appendTimeline(tx, actorId, orderId, 'order.created', `Created order ${orderNumber}.`, {
      customer_id: payload.customer_id,
      total_minor: totals.total_minor,
    })

    await writeAuditLog(tx, {
      eventType: 'order.created',
      action: 'order.create',
      actorId,
      resourceType: 'order',
      resourceId: orderId,
      summary: `Created order ${orderNumber}.`,
      correlationId,
      metadata: {
        customer_id: payload.customer_id,
        total_minor: totals.total_minor,
      },
    })
  })

  return buildDetailOrThrow(context.database, orderId)
}

export async function markOrderPaid(
  context: OrdersServiceContext,
  actorId: string,
  correlationId: string,
  orderId: string,
): Promise<OrderActionResult> {
  const order = await getExistingOrderOrThrow(context.database, orderId)

  if (order.status !== 'awaiting_payment') {
    throw new HttpError(409, 'STATE_TRANSITION_BLOCKED', 'Only awaiting-payment orders can be marked as paid.')
  }

  const paidAt = getNow(context).toISOString()

  await context.database.transaction(async (tx) => {
    await updateOrderState(tx, {
      orderId,
      status: 'paid',
      paymentStatus: 'paid',
      paidAt: toDatabaseTimestamp(paidAt),
    })
    await appendTimeline(tx, actorId, orderId, 'order.paid', `Marked order ${order.order_number} as paid.`)
    await writeAuditLog(tx, {
      eventType: 'order.paid',
      action: 'order.mark_paid',
      actorId,
      resourceType: 'order',
      resourceId: orderId,
      summary: `Marked order ${order.order_number} as paid.`,
      correlationId,
    })
  })

  return toActionResult({
    id: order.id,
    status: 'paid',
    payment_status: 'paid',
  })
}

export async function createFulfillmentTicketForOrder(
  context: OrdersServiceContext,
  actorId: string,
  correlationId: string,
  orderId: string,
): Promise<FulfillmentTicketSummary> {
  const order = await getExistingOrderOrThrow(context.database, orderId)

  if (order.status !== 'paid') {
    throw new HttpError(409, 'STATE_TRANSITION_BLOCKED', 'Only paid orders can be ticketed for fulfillment.')
  }

  const existingTicket = await findLatestTicketByOrderId(context.database, orderId)

  if (existingTicket && ticketStatuses.includes(existingTicket.status) && existingTicket.status !== 'voided') {
    throw new HttpError(409, 'CONFLICT', 'This order already has an active fulfillment ticket.')
  }

  const orderLines = await listOrderLines(context.database, orderId)

  if (orderLines.length === 0) {
    throw new HttpError(409, 'CONFLICT', 'Order has no lines to allocate for fulfillment.')
  }

  const allocationPlan: Array<{
    orderLineId: number
    itemId: string
    itemName: string
    sourceBinId: string
    sourceBinName: string
    requestedQuantity: number
    allocatedQuantity: number
  }> = []

  for (const line of orderLines) {
    let remaining = Number(line.quantity)
    const availableBins = await listAvailableStockForItem(context.database, line.item_id)
    const totalAvailable = availableBins.reduce((sum, entry) => sum + Number(entry.quantity), 0)

    if (totalAvailable < remaining) {
      throw new HttpError(409, 'INSUFFICIENT_STOCK', 'Available in-stock quantity is insufficient to create a fulfillment ticket.', {
        item_id: line.item_id,
        available_qty: totalAvailable,
        requested_qty: remaining,
        shortfall_qty: remaining - totalAvailable,
      })
    }

    for (const bin of availableBins) {
      if (remaining <= 0) {
        break
      }

      const allocated = Math.min(remaining, Number(bin.quantity))
      allocationPlan.push({
        orderLineId: line.id,
        itemId: line.item_id,
        itemName: line.item_name,
        sourceBinId: bin.bin_id,
        sourceBinName: bin.bin_name,
        requestedQuantity: allocated,
        allocatedQuantity: allocated,
      })
      remaining -= allocated
    }
  }

  const ticketId = `ticket_${crypto.randomUUID()}`
  const ticketNumber = createNumber('TKT')
  const readyAt = getNow(context).toISOString()

  await context.database.transaction(async (tx) => {
    await insertFulfillmentTicket(tx, {
      id: ticketId,
      orderId,
      ticketNumber,
      status: 'ready',
      createdBy: actorId,
      readyAt: toDatabaseTimestamp(readyAt),
    })
    await insertInventoryAllocations(
      tx,
      allocationPlan.map((allocation) => ({
        orderId,
        orderLineId: allocation.orderLineId,
        ticketId,
        itemId: allocation.itemId,
        sourceBinId: allocation.sourceBinId,
        requestedQuantity: allocation.requestedQuantity,
        allocatedQuantity: allocation.allocatedQuantity,
        status: 'planned',
      })),
    )
    await updateOrderState(tx, {
      orderId,
      status: 'ticketed',
    })
    await appendTimeline(tx, actorId, orderId, 'order.ticketed', `Created fulfillment ticket ${ticketNumber}.`, {
      ticket_id: ticketId,
      allocation_count: allocationPlan.length,
    })
    await writeAuditLog(tx, {
      eventType: 'order.ticketed',
      action: 'order.ticket',
      actorId,
      resourceType: 'order',
      resourceId: orderId,
      summary: `Created fulfillment ticket ${ticketNumber}.`,
      correlationId,
      metadata: {
        ticket_id: ticketId,
      },
    })
  })

  return {
    id: ticketId,
    ticket_number: ticketNumber,
    status: 'ready',
    created_at: readyAt,
    ready_at: readyAt,
    issued_at: null,
    closed_at: null,
    voided_at: null,
    allocations: allocationPlan.map((allocation, index) => ({
      id: index + 1,
      item_id: allocation.itemId,
      item_name: allocation.itemName,
      source_bin_id: allocation.sourceBinId,
      source_bin_name: allocation.sourceBinName,
      requested_quantity: allocation.requestedQuantity,
      allocated_quantity: allocation.allocatedQuantity,
      status: 'planned',
    })),
  }
}

export async function fulfillOrder(
  context: OrdersServiceContext,
  actorId: string,
  correlationId: string,
  orderId: string,
): Promise<OrderActionResult> {
  const order = await getExistingOrderOrThrow(context.database, orderId)

  if (order.status !== 'ticketed') {
    throw new HttpError(409, 'STATE_TRANSITION_BLOCKED', 'Only ticketed orders can be fulfilled.')
  }

  const ticket = await findLatestTicketByOrderId(context.database, orderId)

  if (!ticket || ticket.status !== 'ready') {
    throw new HttpError(409, 'STATE_TRANSITION_BLOCKED', 'A ready fulfillment ticket is required before fulfillment.')
  }

  const allocations = await listTicketAllocations(context.database, ticket.id)

  if (allocations.length === 0) {
    throw new HttpError(409, 'CONFLICT', 'Fulfillment ticket has no allocations to issue.')
  }

  const nowIso = getNow(context).toISOString()

  await context.database.transaction(async (tx) => {
    for (const allocation of allocations) {
      await commitInventoryMovement(tx, actorId, correlationId, {
        item_id: allocation.item_id,
        quantity: Number(allocation.allocated_quantity),
        from_bin_id: allocation.source_bin_id,
        from_status: 'in_stock',
        to_bin_id: allocation.source_bin_id,
        to_status: 'issued',
        reason_code: 'ISSUE',
        reference: {
          type: 'order',
          id: orderId,
        },
      })
    }

    await updateAllocationStatus(tx, ticket.id, 'issued')
    await updateFulfillmentTicket(tx, {
      ticketId: ticket.id,
      status: 'closed',
      issuedAt: toDatabaseTimestamp(nowIso),
      closedAt: toDatabaseTimestamp(nowIso),
    })
    await updateOrderState(tx, {
      orderId,
      status: 'fulfilled',
      fulfilledAt: toDatabaseTimestamp(nowIso),
    })
    await appendTimeline(tx, actorId, orderId, 'order.fulfilled', `Fulfilled order ${order.order_number}.`, {
      ticket_id: ticket.id,
    })
    await writeAuditLog(tx, {
      eventType: 'order.fulfilled',
      action: 'order.fulfill',
      actorId,
      resourceType: 'order',
      resourceId: orderId,
      summary: `Fulfilled order ${order.order_number}.`,
      correlationId,
      metadata: {
        ticket_id: ticket.id,
      },
    })
  })

  return toActionResult({
    id: order.id,
    status: 'fulfilled',
    payment_status: order.payment_status,
  })
}

export async function rescheduleOrder(
  context: OrdersServiceContext,
  actorId: string,
  correlationId: string,
  orderId: string,
  payload: OrderReschedulePayload,
): Promise<OrderActionResult> {
  const order = await getExistingOrderOrThrow(context.database, orderId)

  if (!['draft', 'awaiting_payment', 'paid'].includes(order.status)) {
    throw new HttpError(409, 'STATE_TRANSITION_BLOCKED', 'Only unfulfilled orders can be rescheduled.')
  }

  const now = getNow(context)
  assertRescheduleWindow(order, now)

  const newStartAt = toIsoTimestamp(payload.new_start_at, 'new_start_at')
  const newEndAt = toIsoTimestamp(payload.new_end_at, 'new_end_at')
  const newStartAtDb = toDatabaseTimestamp(newStartAt)
  const newEndAtDb = toDatabaseTimestamp(newEndAt)
  assertDateRange(newStartAt, newEndAt)

  const orderLines = await listOrderLines(context.database, orderId)

  if (orderLines.length === 0) {
    throw new HttpError(409, 'CONFLICT', 'Order has no lines to reschedule.')
  }

  const rentalDays = calculateRentalDays(newStartAt, newEndAt)
  const pricingLines = orderLines.map((line) => ({
    item_id: line.item_id,
    item_name: line.item_name,
    quantity: Number(line.quantity),
    unit_rate_minor: Number(line.unit_rate_minor),
    rental_days: rentalDays,
    line_total_minor: Number(line.unit_rate_minor) * Number(line.quantity) * rentalDays,
  }))
  const totals = summarizePricing(pricingLines)

  await context.database.transaction(async (tx) => {
    await updateOrderLinesForRentalDays(
      tx,
      orderLines.map((line) => ({
        lineId: line.id,
        rentalDays,
        lineTotalMinor: Number(line.unit_rate_minor) * Number(line.quantity) * rentalDays,
      })),
    )
    await updateOrderAmountsAndSchedule(tx, {
      orderId,
      scheduledStartAt: newStartAtDb,
      scheduledEndAt: newEndAtDb,
      subtotalMinor: totals.subtotal_minor,
      taxMinor: totals.tax_minor,
      totalMinor: totals.total_minor,
    })
    await createPersistedSnapshot(tx, actorId, orderId, pricingLines)
    await insertRescheduleRecord(tx, {
      id: `reschedule_${crypto.randomUUID()}`,
      orderId,
      previousStartAt: toDatabaseTimestamp(order.scheduled_start_at),
      previousEndAt: toDatabaseTimestamp(order.scheduled_end_at),
      newStartAt: newStartAtDb,
      newEndAt: newEndAtDb,
      reason: payload.reason.trim(),
      createdBy: actorId,
    })
    await appendTimeline(tx, actorId, orderId, 'order.rescheduled', `Rescheduled order ${order.order_number}.`, {
      previous_start_at: order.scheduled_start_at,
      previous_end_at: order.scheduled_end_at,
      new_start_at: newStartAt,
      new_end_at: newEndAt,
      reason: payload.reason.trim(),
    })
    await writeAuditLog(tx, {
      eventType: 'order.rescheduled',
      action: 'order.reschedule',
      actorId,
      resourceType: 'order',
      resourceId: orderId,
      summary: `Rescheduled order ${order.order_number}.`,
      correlationId,
      metadata: {
        new_start_at: newStartAt,
        new_end_at: newEndAt,
      },
    })
  })

  return toActionResult(order)
}

export async function cancelOrder(
  context: OrdersServiceContext,
  actorId: string,
  correlationId: string,
  orderId: string,
  reason: string,
): Promise<OrderCancellationResult> {
  const order = await getExistingOrderOrThrow(context.database, orderId)

  if (!['draft', 'awaiting_payment', 'paid', 'ticketed'].includes(order.status)) {
    throw new HttpError(409, 'STATE_TRANSITION_BLOCKED', 'Only open orders can be cancelled.')
  }

  const trimmedReason = reason.trim()

  if (!trimmedReason) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Cancellation reason is required.')
  }

  const nowIso = getNow(context).toISOString()
  const feeMinor = calculateCancellationFee(Number(order.total_minor), order.created_at, new Date(nowIso))
  const latestTicket = await findLatestTicketByOrderId(context.database, orderId)
  const refundableAmount = order.payment_status === 'paid' ? Math.max(Number(order.total_minor) - feeMinor, 0) : 0
  const policy = buildPolicySnapshot()

  await context.database.transaction(async (tx) => {
    if (latestTicket && latestTicket.status === 'ready') {
      await updateFulfillmentTicket(tx, {
        ticketId: latestTicket.id,
        status: 'voided',
        voidedAt: toDatabaseTimestamp(nowIso),
      })
      await updateAllocationStatus(tx, latestTicket.id, 'voided')
    }

    await insertCancellationRecord(tx, {
      id: `cancel_${crypto.randomUUID()}`,
      orderId,
      cancellationFeeMinor: feeMinor,
      currencyCode: ordersPolicy.currency,
      reason: trimmedReason,
      policyJson: JSON.stringify(policy),
      createdBy: actorId,
    })
    await updateOrderState(tx, {
      orderId,
      status: 'cancelled',
      cancelledAt: toDatabaseTimestamp(nowIso),
    })
    await appendTimeline(tx, actorId, orderId, 'order.cancelled', `Cancelled order ${order.order_number}.`, {
      cancellation_fee_minor: feeMinor,
      reason: trimmedReason,
    })
    await writeAuditLog(tx, {
      eventType: 'order.cancelled',
      action: 'order.cancel',
      actorId,
      resourceType: 'order',
      resourceId: orderId,
      summary: `Cancelled order ${order.order_number}.`,
      correlationId,
      metadata: {
        cancellation_fee_minor: feeMinor,
      },
    })
  })

  return {
    order_id: order.id,
    status: 'cancelled',
    payment_status: order.payment_status,
    cancellation_fee: {
      amount_minor: feeMinor,
      currency: ordersPolicy.currency,
    },
    refundable_balance: {
      amount_minor: refundableAmount,
      currency: ordersPolicy.currency,
    },
    policy_applied: policy,
  }
}

export async function refundOrder(
  context: OrdersServiceContext,
  actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor,
  actorId: string,
  correlationId: string,
  orderId: string,
  payload: OrderRefundPayload,
): Promise<OrderActionResult> {
  const order = await getExistingOrderOrThrow(context.database, orderId)
  assertRefundScope(toScopeActor(actor), order)

  if (!['paid', 'cancelled'].includes(order.status) || order.payment_status !== 'paid' || !orderPaymentStatuses.includes(order.payment_status)) {
    throw new HttpError(409, 'STATE_TRANSITION_BLOCKED', 'Only paid or cancelled paid orders can be refunded.')
  }

  const trimmedReason = payload.reason.trim()

  if (!trimmedReason) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Refund reason is required.')
  }

  const [refunds, latestCancellation] = await Promise.all([
    listRefundRequests(context.database, orderId),
    findLatestCancellationRecord(context.database, orderId),
  ])
  const alreadyRefunded = refunds.reduce((sum, refund) => sum + Number(refund.amount_minor), 0)
  const maxRefundable = Math.max(
    Number(order.total_minor) - Number(latestCancellation?.cancellation_fee_minor ?? 0) - alreadyRefunded,
    0,
  )
  const amountMinor = payload.amount_minor ?? maxRefundable

  if (!amountMinor || amountMinor <= 0 || amountMinor > maxRefundable) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Refund amount must be greater than zero and no more than the refundable balance.', {
      refundable_balance_minor: maxRefundable,
    })
  }

  const refundedAt = getNow(context).toISOString()

  await context.database.transaction(async (tx) => {
    await insertRefundRequest(tx, {
      id: `refund_${crypto.randomUUID()}`,
      orderId,
      amountMinor,
      currencyCode: ordersPolicy.currency,
      reason: trimmedReason,
      status: 'approved',
      createdBy: actorId,
    })
    await updateOrderState(tx, {
      orderId,
      status: 'refunded',
      paymentStatus: 'refunded',
      refundedAt: toDatabaseTimestamp(refundedAt),
    })
    await appendTimeline(tx, actorId, orderId, 'order.refunded', `Refunded order ${order.order_number}.`, {
      amount_minor: amountMinor,
      reason: trimmedReason,
    })
    await writeAuditLog(tx, {
      eventType: 'order.refund.requested',
      action: 'order.refund',
      actorId,
      resourceType: 'order',
      resourceId: orderId,
      summary: `Refunded order ${order.order_number}.`,
      correlationId,
      metadata: {
        amount_minor: amountMinor,
      },
    })
  })

  return {
    order_id: order.id,
    status: 'refunded',
    payment_status: 'refunded',
  }
}

export async function getOrderTimeline(
  context: OrdersServiceContext,
  actor: Pick<AuthenticatedUser, 'id' | 'roles'> | ScopeActor,
  orderId: string,
): Promise<OrderTimelineEvent[]> {
  const order = await getExistingOrderOrThrow(context.database, orderId)
  assertOrderReadScope(toScopeActor(actor), order)
  return listTimeline(context.database, orderId)
}

export async function revealCustomerContact(
  context: OrdersServiceContext,
  actorId: string,
  correlationId: string,
  orderId: string,
  reason: string,
): Promise<CustomerContactRevealResult> {
  const order = await getExistingOrderOrThrow(context.database, orderId)
  const customer = await findCustomerById(context.database, order.customer_id)

  if (!customer) {
    throw new HttpError(404, 'NOT_FOUND', 'Customer was not found for this order.')
  }

  const trimmedReason = reason.trim()

  if (!trimmedReason) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Reveal reason is required.')
  }

  await writePrivacyAccessLog(context.database, {
    actorId,
    resourceType: 'customer_contact',
    resourceId: customer.id,
    fieldGroup: 'customer_contact',
    reason: trimmedReason,
    correlationId,
  })

  return {
    customer_id: customer.id,
    email: customer.email_encrypted ? decryptSensitiveValue(context.config.privacy.fieldEncryptionKey, customer.email_encrypted) : null,
    phone: customer.phone_encrypted ? decryptSensitiveValue(context.config.privacy.fieldEncryptionKey, customer.phone_encrypted) : null,
  }
}
