import type {
  CustomerSummary,
  FulfillmentAllocationSummary,
  FulfillmentTicketSummary,
  OrderDetail,
  OrderPricingSnapshot,
  OrderSummary,
  OrderTimelineEvent,
  RefundRequestSummary,
} from '@leaseops/shared'

import type { DatabaseExecutor } from '../../db/client.js'

function parseJsonValue<T>(value: unknown): T {
  if (typeof value === 'string') {
    return JSON.parse(value) as T
  }

  return value as T
}

export interface CustomerRecord {
  id: string
  customer_number: string
  display_name: string
  company_name: string | null
  email_encrypted?: string | null
  email_masked: string | null
  phone_encrypted?: string | null
  phone_masked: string | null
  notes: string | null
  created_by?: string
  created_at: string
}

export interface CustomerSummaryRecord extends CustomerSummary {
  created_by: string
}

export interface OrderRecord {
  id: string
  order_number: string
  customer_id: string
  status: OrderDetail['status']
  payment_status: OrderDetail['payment_status']
  scheduled_start_at: string
  scheduled_end_at: string
  notes: string | null
  currency_code: string
  subtotal_minor: number
  tax_minor: number
  total_minor: number
  paid_at: string | null
  fulfilled_at: string | null
  cancelled_at: string | null
  refunded_at: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export interface OrderSummaryRecord extends OrderSummary {
  created_by: string
}

export interface ItemRateRecord {
  id: string
  name: string
  sku: string
  daily_rate_minor: number
  tracking_mode: 'standard' | 'batch' | 'serial'
}

export interface OrderLineRecord {
  id: number
  order_id: string
  item_id: string
  item_name: string
  quantity: number
  unit_rate_minor: number
  rental_days: number
  line_total_minor: number
  description: string | null
}

export interface PricingSnapshotRecord {
  id: string
  order_id: string
  subtotal_minor: number
  tax_minor: number
  total_minor: number
  currency_code: string
  pricing_json: string
  policy_json: string
  created_at: string
}

export interface TimelineRecord {
  id: string
  event_type: string
  summary: string
  actor_display_name: string | null
  metadata_json: string | null
  created_at: string
}

export interface RefundRecord {
  id: string
  amount_minor: number
  currency_code: string
  reason: string
  status: 'requested' | 'approved'
  created_at: string
}

export interface CancellationRecord {
  id: string
  cancellation_fee_minor: number
  currency_code: string
  reason: string
  policy_json: string
  created_at: string
}

export interface TicketRecord {
  id: string
  ticket_number: string
  status: FulfillmentTicketSummary['status']
  created_at: string
  ready_at: string | null
  issued_at: string | null
  closed_at: string | null
  voided_at: string | null
}

export interface AvailableStockRecord {
  item_id: string
  item_name: string
  bin_id: string
  bin_name: string
  quantity: number
}

export function toCustomerSummary(record: Pick<CustomerRecord, 'id' | 'customer_number' | 'display_name' | 'company_name' | 'email_masked' | 'phone_masked' | 'notes' | 'created_at'>): CustomerSummary {
  return {
    id: record.id,
    customer_number: record.customer_number,
    display_name: record.display_name,
    company_name: record.company_name,
    email_masked: record.email_masked,
    phone_masked: record.phone_masked,
    notes: record.notes,
    created_at: record.created_at,
  }
}

export function toOrderSummary(record: Pick<OrderSummaryRecord, 'id' | 'order_number' | 'customer_id' | 'customer_name' | 'status' | 'payment_status' | 'scheduled_start_at' | 'scheduled_end_at' | 'total_minor' | 'currency' | 'latest_ticket_status' | 'created_at'>): OrderSummary {
  return {
    id: record.id,
    order_number: record.order_number,
    customer_id: record.customer_id,
    customer_name: record.customer_name,
    status: record.status,
    payment_status: record.payment_status,
    scheduled_start_at: record.scheduled_start_at,
    scheduled_end_at: record.scheduled_end_at,
    total_minor: record.total_minor,
    currency: record.currency,
    latest_ticket_status: record.latest_ticket_status,
    created_at: record.created_at,
  }
}

export async function listCustomerRecords(database: DatabaseExecutor): Promise<CustomerSummaryRecord[]> {
  return database.query<CustomerSummaryRecord>(
    `SELECT id, customer_number, display_name, company_name, email_masked, phone_masked, notes, created_by, created_at
     FROM customers
     ORDER BY created_at DESC, display_name ASC`,
  )
}

export async function findCustomerById(database: DatabaseExecutor, customerId: string): Promise<CustomerRecord | null> {
  const rows = await database.query<CustomerRecord>(
    `SELECT id, customer_number, display_name, company_name, email_encrypted, email_masked, phone_encrypted, phone_masked, notes, created_by, created_at
     FROM customers
     WHERE id = ?
     LIMIT 1`,
    [customerId],
  )

  return rows[0] ?? null
}

export async function createCustomerRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    customerNumber: string
    displayName: string
    companyName: string | null
    emailEncrypted: string | null
    emailMasked: string | null
    phoneEncrypted: string | null
    phoneMasked: string | null
    notes: string | null
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO customers (
      id,
      customer_number,
      display_name,
      company_name,
      email_encrypted,
      email_masked,
      phone_encrypted,
      phone_masked,
      notes,
      created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.customerNumber,
      input.displayName,
      input.companyName,
      input.emailEncrypted,
      input.emailMasked,
      input.phoneEncrypted,
      input.phoneMasked,
      input.notes,
      input.createdBy,
    ],
  )
}

export async function listOrderSummaryRecords(database: DatabaseExecutor): Promise<OrderSummaryRecord[]> {
  return database.query<OrderSummaryRecord>(
    `SELECT
      orders.id,
      orders.order_number,
      orders.customer_id,
      customers.display_name AS customer_name,
      orders.status,
      orders.payment_status,
      orders.scheduled_start_at,
      orders.scheduled_end_at,
      orders.total_minor,
      orders.currency_code AS currency,
      latest_ticket.status AS latest_ticket_status,
      orders.created_by,
      orders.created_at
     FROM orders
     INNER JOIN customers ON customers.id = orders.customer_id
     LEFT JOIN fulfillment_tickets AS latest_ticket
       ON latest_ticket.id = (
         SELECT ft.id
         FROM fulfillment_tickets AS ft
         WHERE ft.order_id = orders.id
         ORDER BY ft.created_at DESC
         LIMIT 1
       )
     ORDER BY orders.created_at DESC, orders.order_number DESC`,
  )
}

export async function findOrderById(database: DatabaseExecutor, orderId: string): Promise<OrderRecord | null> {
  const rows = await database.query<OrderRecord>(
    `SELECT
      id,
      order_number,
      customer_id,
      status,
      payment_status,
      scheduled_start_at,
      scheduled_end_at,
      notes,
      currency_code,
      subtotal_minor,
      tax_minor,
      total_minor,
      paid_at,
      fulfilled_at,
      cancelled_at,
      refunded_at,
      created_by,
      created_at,
      updated_at
     FROM orders
     WHERE id = ?
     LIMIT 1`,
    [orderId],
  )

  return rows[0] ?? null
}

export async function createOrderRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    orderNumber: string
    customerId: string
    status: string
    paymentStatus: string
    scheduledStartAt: string
    scheduledEndAt: string
    notes: string | null
    currencyCode: string
    subtotalMinor: number
    taxMinor: number
    totalMinor: number
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO orders (
      id,
      order_number,
      customer_id,
      status,
      payment_status,
      scheduled_start_at,
      scheduled_end_at,
      notes,
      currency_code,
      subtotal_minor,
      tax_minor,
      total_minor,
      created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.orderNumber,
      input.customerId,
      input.status,
      input.paymentStatus,
      input.scheduledStartAt,
      input.scheduledEndAt,
      input.notes,
      input.currencyCode,
      input.subtotalMinor,
      input.taxMinor,
      input.totalMinor,
      input.createdBy,
    ],
  )
}

export async function updateOrderAmountsAndSchedule(
  database: DatabaseExecutor,
  input: {
    orderId: string
    scheduledStartAt: string
    scheduledEndAt: string
    subtotalMinor: number
    taxMinor: number
    totalMinor: number
  },
): Promise<void> {
  await database.execute(
    `UPDATE orders
     SET scheduled_start_at = ?,
         scheduled_end_at = ?,
         subtotal_minor = ?,
         tax_minor = ?,
         total_minor = ?
     WHERE id = ?`,
    [
      input.scheduledStartAt,
      input.scheduledEndAt,
      input.subtotalMinor,
      input.taxMinor,
      input.totalMinor,
      input.orderId,
    ],
  )
}

export async function updateOrderState(
  database: DatabaseExecutor,
  input: {
    orderId: string
    status: string
    paymentStatus?: string
    paidAt?: string | null
    fulfilledAt?: string | null
    cancelledAt?: string | null
    refundedAt?: string | null
  },
): Promise<void> {
  await database.execute(
    `UPDATE orders
     SET status = ?,
         payment_status = COALESCE(?, payment_status),
         paid_at = COALESCE(?, paid_at),
         fulfilled_at = COALESCE(?, fulfilled_at),
         cancelled_at = COALESCE(?, cancelled_at),
         refunded_at = COALESCE(?, refunded_at)
     WHERE id = ?`,
    [
      input.status,
      input.paymentStatus ?? null,
      input.paidAt ?? null,
      input.fulfilledAt ?? null,
      input.cancelledAt ?? null,
      input.refundedAt ?? null,
      input.orderId,
    ],
  )
}

export async function createOrderLines(
  database: DatabaseExecutor,
  input: Array<{
    orderId: string
    itemId: string
    quantity: number
    unitRateMinor: number
    rentalDays: number
    lineTotalMinor: number
    description: string | null
  }>,
): Promise<void> {
  for (const line of input) {
    await database.execute(
      `INSERT INTO order_lines (
        order_id,
        item_id,
        quantity,
        unit_rate_minor,
        rental_days,
        line_total_minor,
        description
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        line.orderId,
        line.itemId,
        line.quantity,
        line.unitRateMinor,
        line.rentalDays,
        line.lineTotalMinor,
        line.description,
      ],
    )
  }
}

export async function updateOrderLinesForRentalDays(
  database: DatabaseExecutor,
  input: Array<{ lineId: number; rentalDays: number; lineTotalMinor: number }>,
): Promise<void> {
  for (const line of input) {
    await database.execute(
      'UPDATE order_lines SET rental_days = ?, line_total_minor = ? WHERE id = ?',
      [line.rentalDays, line.lineTotalMinor, line.lineId],
    )
  }
}

export async function listOrderLines(database: DatabaseExecutor, orderId: string): Promise<OrderLineRecord[]> {
  return database.query<OrderLineRecord>(
    `SELECT
      order_lines.id,
      order_lines.order_id,
      order_lines.item_id,
      items.name AS item_name,
      order_lines.quantity,
      order_lines.unit_rate_minor,
      order_lines.rental_days,
      order_lines.line_total_minor,
      order_lines.description
     FROM order_lines
     INNER JOIN items ON items.id = order_lines.item_id
     WHERE order_lines.order_id = ?
     ORDER BY order_lines.id ASC`,
    [orderId],
  )
}

export async function listRentableItems(database: DatabaseExecutor, itemIds: string[]): Promise<ItemRateRecord[]> {
  if (itemIds.length === 0) {
    return []
  }

  const placeholders = itemIds.map(() => '?').join(', ')

  return database.query<ItemRateRecord>(
    `SELECT id, name, sku, daily_rate_minor, tracking_mode
     FROM items
     WHERE id IN (${placeholders}) AND is_active = 1`,
    itemIds,
  )
}

export async function insertPricingSnapshot(
  database: DatabaseExecutor,
  input: {
    id: string
    orderId: string
    subtotalMinor: number
    taxMinor: number
    totalMinor: number
    currencyCode: string
    pricingJson: string
    policyJson: string
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO order_pricing_snapshots (
      id,
      order_id,
      subtotal_minor,
      tax_minor,
      total_minor,
      currency_code,
      pricing_json,
      policy_json,
      created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.orderId,
      input.subtotalMinor,
      input.taxMinor,
      input.totalMinor,
      input.currencyCode,
      input.pricingJson,
      input.policyJson,
      input.createdBy,
    ],
  )
}

export async function findLatestPricingSnapshot(
  database: DatabaseExecutor,
  orderId: string,
): Promise<PricingSnapshotRecord | null> {
  const rows = await database.query<PricingSnapshotRecord>(
    `SELECT
      id,
      order_id,
      subtotal_minor,
      tax_minor,
      total_minor,
      currency_code,
      pricing_json,
      policy_json,
      created_at
     FROM order_pricing_snapshots
     WHERE order_id = ?
     ORDER BY created_at DESC
     LIMIT 1`,
    [orderId],
  )

  return rows[0] ?? null
}

export async function insertTimelineEntry(
  database: DatabaseExecutor,
  input: {
    id: string
    orderId: string
    eventType: string
    summary: string
    actorId: string
    metadataJson: string | null
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO order_timeline (id, order_id, event_type, summary, actor_id, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [input.id, input.orderId, input.eventType, input.summary, input.actorId, input.metadataJson],
  )
}

export async function listTimeline(database: DatabaseExecutor, orderId: string): Promise<OrderTimelineEvent[]> {
  const rows = await database.query<TimelineRecord>(
    `SELECT
      order_timeline.id,
      order_timeline.event_type,
      order_timeline.summary,
      users.display_name AS actor_display_name,
      order_timeline.metadata_json,
      order_timeline.created_at
     FROM order_timeline
     LEFT JOIN users ON users.id = order_timeline.actor_id
     WHERE order_timeline.order_id = ?
     ORDER BY order_timeline.created_at DESC, order_timeline.id DESC`,
    [orderId],
  )

  return rows.map((row) => ({
    id: row.id,
    event_type: row.event_type,
    summary: row.summary,
    actor_display_name: row.actor_display_name,
    created_at: row.created_at,
    metadata: row.metadata_json ? parseJsonValue<Record<string, unknown>>(row.metadata_json) : null,
  }))
}

export async function insertRescheduleRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    orderId: string
    previousStartAt: string
    previousEndAt: string
    newStartAt: string
    newEndAt: string
    reason: string
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO order_reschedules (
      id,
      order_id,
      previous_start_at,
      previous_end_at,
      new_start_at,
      new_end_at,
      reason,
      created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.orderId,
      input.previousStartAt,
      input.previousEndAt,
      input.newStartAt,
      input.newEndAt,
      input.reason,
      input.createdBy,
    ],
  )
}

export async function insertCancellationRecord(
  database: DatabaseExecutor,
  input: {
    id: string
    orderId: string
    cancellationFeeMinor: number
    currencyCode: string
    reason: string
    policyJson: string
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO order_cancellations (
      id,
      order_id,
      cancellation_fee_minor,
      currency_code,
      reason,
      policy_json,
      created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.orderId,
      input.cancellationFeeMinor,
      input.currencyCode,
      input.reason,
      input.policyJson,
      input.createdBy,
    ],
  )
}

export async function findLatestCancellationRecord(
  database: DatabaseExecutor,
  orderId: string,
): Promise<CancellationRecord | null> {
  const rows = await database.query<CancellationRecord>(
    `SELECT id, cancellation_fee_minor, currency_code, reason, policy_json, created_at
     FROM order_cancellations
     WHERE order_id = ?
     ORDER BY created_at DESC
     LIMIT 1`,
    [orderId],
  )

  return rows[0] ?? null
}

export async function insertRefundRequest(
  database: DatabaseExecutor,
  input: {
    id: string
    orderId: string
    amountMinor: number
    currencyCode: string
    reason: string
    status: 'requested' | 'approved'
    createdBy: string
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO refund_requests (id, order_id, amount_minor, currency_code, reason, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [input.id, input.orderId, input.amountMinor, input.currencyCode, input.reason, input.status, input.createdBy],
  )
}

export async function listRefundRequests(database: DatabaseExecutor, orderId: string): Promise<RefundRequestSummary[]> {
  return database.query<RefundRequestSummary>(
    `SELECT id, amount_minor, currency_code AS currency, reason, status, created_at
     FROM refund_requests
     WHERE order_id = ?
     ORDER BY created_at DESC`,
    [orderId],
  )
}

export async function insertFulfillmentTicket(
  database: DatabaseExecutor,
  input: {
    id: string
    orderId: string
    ticketNumber: string
    status: FulfillmentTicketSummary['status']
    createdBy: string
    readyAt: string | null
  },
): Promise<void> {
  await database.execute(
    `INSERT INTO fulfillment_tickets (id, order_id, ticket_number, status, created_by, ready_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [input.id, input.orderId, input.ticketNumber, input.status, input.createdBy, input.readyAt],
  )
}

export async function findLatestTicketByOrderId(database: DatabaseExecutor, orderId: string): Promise<TicketRecord | null> {
  const rows = await database.query<TicketRecord>(
    `SELECT id, ticket_number, status, created_at, ready_at, issued_at, closed_at, voided_at
     FROM fulfillment_tickets
     WHERE order_id = ?
     ORDER BY created_at DESC
     LIMIT 1`,
    [orderId],
  )

  return rows[0] ?? null
}

export async function updateFulfillmentTicket(
  database: DatabaseExecutor,
  input: {
    ticketId: string
    status: FulfillmentTicketSummary['status']
    issuedAt?: string | null
    closedAt?: string | null
    voidedAt?: string | null
  },
): Promise<void> {
  await database.execute(
    `UPDATE fulfillment_tickets
     SET status = ?,
         issued_at = COALESCE(?, issued_at),
         closed_at = COALESCE(?, closed_at),
         voided_at = COALESCE(?, voided_at)
     WHERE id = ?`,
    [input.status, input.issuedAt ?? null, input.closedAt ?? null, input.voidedAt ?? null, input.ticketId],
  )
}

export async function insertInventoryAllocations(
  database: DatabaseExecutor,
  input: Array<{
    orderId: string
    orderLineId: number
    ticketId: string
    itemId: string
    sourceBinId: string
    requestedQuantity: number
    allocatedQuantity: number
    status: 'planned' | 'issued' | 'voided'
  }>,
): Promise<void> {
  for (const allocation of input) {
    await database.execute(
      `INSERT INTO inventory_allocations (
        order_id,
        order_line_id,
        ticket_id,
        item_id,
        source_bin_id,
        requested_quantity,
        allocated_quantity,
        status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        allocation.orderId,
        allocation.orderLineId,
        allocation.ticketId,
        allocation.itemId,
        allocation.sourceBinId,
        allocation.requestedQuantity,
        allocation.allocatedQuantity,
        allocation.status,
      ],
    )
  }
}

export async function updateAllocationStatus(
  database: DatabaseExecutor,
  ticketId: string,
  status: 'planned' | 'issued' | 'voided',
): Promise<void> {
  await database.execute('UPDATE inventory_allocations SET status = ? WHERE ticket_id = ?', [status, ticketId])
}

export async function listTicketAllocations(
  database: DatabaseExecutor,
  ticketId: string,
): Promise<FulfillmentAllocationSummary[]> {
  return database.query<FulfillmentAllocationSummary>(
    `SELECT
      inventory_allocations.id,
      inventory_allocations.item_id,
      items.name AS item_name,
      inventory_allocations.source_bin_id,
      bins.name AS source_bin_name,
      inventory_allocations.requested_quantity,
      inventory_allocations.allocated_quantity,
      inventory_allocations.status
     FROM inventory_allocations
     INNER JOIN items ON items.id = inventory_allocations.item_id
     INNER JOIN bins ON bins.id = inventory_allocations.source_bin_id
     WHERE inventory_allocations.ticket_id = ?
     ORDER BY inventory_allocations.id ASC`,
    [ticketId],
  )
}

export async function listAvailableStockForItem(
  database: DatabaseExecutor,
  itemId: string,
): Promise<AvailableStockRecord[]> {
  return database.query<AvailableStockRecord>(
    `SELECT
      inventory_balance_projections.item_id,
      items.name AS item_name,
      inventory_balance_projections.bin_id,
      bins.name AS bin_name,
      inventory_balance_projections.quantity
     FROM inventory_balance_projections
     INNER JOIN bins ON bins.id = inventory_balance_projections.bin_id
     INNER JOIN items ON items.id = inventory_balance_projections.item_id
     WHERE inventory_balance_projections.item_id = ?
       AND inventory_balance_projections.status = 'in_stock'
       AND inventory_balance_projections.quantity > 0
     ORDER BY inventory_balance_projections.quantity DESC, bins.name ASC`,
    [itemId],
  )
}

export async function buildOrderDetail(
  database: DatabaseExecutor,
  order: OrderRecord,
): Promise<OrderDetail | null> {
  const [customer, pricingSnapshot, timeline, refunds, ticket, lines] = await Promise.all([
    findCustomerById(database, order.customer_id),
    findLatestPricingSnapshot(database, order.id),
    listTimeline(database, order.id),
    listRefundRequests(database, order.id),
    findLatestTicketByOrderId(database, order.id),
    listOrderLines(database, order.id),
  ])

  if (!customer || !pricingSnapshot) {
    return null
  }

  const pricing = parseJsonValue<OrderPricingSnapshot['lines']>(pricingSnapshot.pricing_json)
  const policy = parseJsonValue<OrderPricingSnapshot['policy']>(pricingSnapshot.policy_json)

  return {
    id: order.id,
    order_number: order.order_number,
    customer: toCustomerSummary(customer),
    status: order.status,
    payment_status: order.payment_status,
    scheduled_start_at: order.scheduled_start_at,
    scheduled_end_at: order.scheduled_end_at,
    notes: order.notes,
    currency: order.currency_code,
    pricing_snapshot: {
      id: pricingSnapshot.id,
      subtotal_minor: pricingSnapshot.subtotal_minor,
      tax_minor: pricingSnapshot.tax_minor,
      total_minor: pricingSnapshot.total_minor,
      currency: pricingSnapshot.currency_code,
      lines: pricing.length > 0 ? pricing : lines.map((line) => ({
        item_id: line.item_id,
        item_name: line.item_name,
        quantity: line.quantity,
        unit_rate_minor: line.unit_rate_minor,
        rental_days: line.rental_days,
        line_total_minor: line.line_total_minor,
      })),
      policy,
      created_at: pricingSnapshot.created_at,
    },
    ticket: ticket
      ? {
          id: ticket.id,
          ticket_number: ticket.ticket_number,
          status: ticket.status,
          created_at: ticket.created_at,
          ready_at: ticket.ready_at,
          issued_at: ticket.issued_at,
          closed_at: ticket.closed_at,
          voided_at: ticket.voided_at,
          allocations: await listTicketAllocations(database, ticket.id),
        }
      : null,
    timeline,
    refunds,
    created_at: order.created_at,
  }
}
