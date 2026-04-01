import { describe, expect, it } from 'vitest'

import {
  cancelOrder,
  createFulfillmentTicketForOrder,
  getCustomers,
  getOrderDetail,
  getOrders,
  createOrder,
  revealCustomerContact,
  refundOrder,
  rescheduleOrder,
} from '../src/modules/orders/service.js'
import { encryptSensitiveValue } from '../src/lib/sensitive.js'

class FakeOrdersDatabase {
  private customers = new Map<string, Record<string, unknown>>([
    [
      'customer_seed_1',
      {
        id: 'customer_seed_1',
        customer_number: 'CUS-SEED-1',
        display_name: 'Alex Morgan',
        company_name: 'North Pier Events',
        email_encrypted: null,
        email_masked: 'al***@customer.local',
        phone_encrypted: null,
        phone_masked: '***-***-0100',
        notes: null,
        created_by: 'user_customer_service_1',
        created_at: '2026-03-20T12:00:00.000Z',
      },
    ],
  ])

  private items = new Map<string, Record<string, unknown>>([
    [
      'item_portable_ac',
      {
        id: 'item_portable_ac',
        name: 'Portable Air Conditioner',
        sku: 'RENT-AC-01',
        daily_rate_minor: 4500,
        tracking_mode: 'standard',
      },
    ],
  ])

  private orders = new Map<string, Record<string, unknown>>()
  private orderLines: Array<Record<string, unknown>> = []
  private pricingSnapshots: Array<Record<string, unknown>> = []
  private timeline: Array<Record<string, unknown>> = []
  private cancellations: Array<Record<string, unknown>> = []
  private privacyAccessLogs: Array<Record<string, unknown>> = []
  private refunds: Array<Record<string, unknown>> = []
  private tickets: Array<Record<string, unknown>> = []
  private allocations: Array<Record<string, unknown>> = []
  private lineId = 1
  private allocationId = 1

  async query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
    if (sql.includes('FROM customers') && sql.includes('ORDER BY created_at DESC, display_name ASC')) {
      return [...this.customers.values()]
        .sort((left, right) => String(right.created_at).localeCompare(String(left.created_at))) as T[]
    }

    if (sql.includes('FROM customers') && sql.includes('WHERE id = ?')) {
      const record = this.customers.get(values[0] as string)
      return record ? ([record] as T[]) : []
    }

    if (sql.includes('FROM orders') && sql.includes('LEFT JOIN fulfillment_tickets AS latest_ticket')) {
      return [...this.orders.values()]
        .map((order) => ({
          id: order.id,
          order_number: order.order_number,
          customer_id: order.customer_id,
          customer_name: this.customers.get(order.customer_id as string)?.display_name,
          status: order.status,
          payment_status: order.payment_status,
          scheduled_start_at: order.scheduled_start_at,
          scheduled_end_at: order.scheduled_end_at,
          total_minor: order.total_minor,
          currency: order.currency_code,
          latest_ticket_status: [...this.tickets].reverse().find((ticket) => ticket.order_id === order.id)?.status ?? null,
          created_by: order.created_by,
          created_at: order.created_at,
        })) as T[]
    }

    if (sql.includes('FROM items') && sql.includes('WHERE id IN')) {
      return values
        .map((itemId) => this.items.get(itemId as string))
        .filter(Boolean) as T[]
    }

    if (sql.includes('FROM orders') && sql.includes('WHERE id = ?')) {
      const record = this.orders.get(values[0] as string)
      return record ? ([record] as T[]) : []
    }

    if (sql.includes('FROM order_lines') && sql.includes('INNER JOIN items')) {
      const orderId = values[0] as string
      return this.orderLines
        .filter((line) => line.order_id === orderId)
        .map((line) => ({
          ...line,
          item_name: this.items.get(line.item_id as string)?.name,
        })) as T[]
    }

    if (sql.includes('FROM order_pricing_snapshots')) {
      const orderId = values[0] as string
      const snapshot = [...this.pricingSnapshots].reverse().find((entry) => entry.order_id === orderId)
      return snapshot ? ([snapshot] as T[]) : []
    }

    if (sql.includes('FROM order_timeline')) {
      const orderId = values[0] as string
      return this.timeline
        .filter((entry) => entry.order_id === orderId)
        .map((entry) => ({
          ...entry,
          actor_display_name: 'Admin User',
        })) as T[]
    }

    if (sql.includes('FROM refund_requests')) {
      const orderId = values[0] as string
      return this.refunds.filter((entry) => entry.order_id === orderId) as T[]
    }

    if (sql.includes('FROM fulfillment_tickets')) {
      const orderId = values[0] as string
      const ticket = [...this.tickets].reverse().find((entry) => entry.order_id === orderId)
      return ticket ? ([ticket] as T[]) : []
    }

    if (sql.includes('FROM inventory_allocations')) {
      const ticketId = values[0] as string
      return this.allocations
        .filter((entry) => entry.ticket_id === ticketId)
        .map((entry) => ({
          ...entry,
          item_name: this.items.get(entry.item_id as string)?.name,
          source_bin_name: 'A01',
        })) as T[]
    }

    if (sql.includes('FROM inventory_balance_projections')) {
      const itemId = values[0] as string
      if (itemId !== 'item_portable_ac') {
        return []
      }

      return [
        {
          item_id: 'item_portable_ac',
          item_name: 'Portable Air Conditioner',
          bin_id: 'bin_a01',
          bin_name: 'A01',
          quantity: 1,
        },
      ] as T[]
    }

    return []
  }

  async execute(sql: string, values: unknown[] = []): Promise<void> {
    if (sql.includes('INSERT INTO audit_logs')) {
      return
    }

    if (sql.includes('INSERT INTO privacy_access_logs')) {
      this.privacyAccessLogs.push({
        actor_id: values[0],
        resource_type: values[1],
        resource_id: values[2],
        field_group: values[3],
        reason: values[4],
        correlation_id: values[5],
      })
      return
    }

    if (sql.includes('INSERT INTO orders')) {
      this.orders.set(values[0] as string, {
        id: values[0],
        order_number: values[1],
        customer_id: values[2],
        status: values[3],
        payment_status: values[4],
        scheduled_start_at: values[5],
        scheduled_end_at: values[6],
        notes: values[7],
        currency_code: values[8],
        subtotal_minor: values[9],
        tax_minor: values[10],
        total_minor: values[11],
        paid_at: null,
        fulfilled_at: null,
        cancelled_at: null,
        refunded_at: null,
        created_by: values[12],
        created_at: '2026-03-20T12:00:00.000Z',
        updated_at: '2026-03-20T12:00:00.000Z',
      })
      return
    }

    if (sql.includes('INSERT INTO order_lines')) {
      this.orderLines.push({
        id: this.lineId++,
        order_id: values[0],
        item_id: values[1],
        quantity: values[2],
        unit_rate_minor: values[3],
        rental_days: values[4],
        line_total_minor: values[5],
        description: values[6],
      })
      return
    }

    if (sql.includes('UPDATE order_lines SET rental_days = ?')) {
      const line = this.orderLines.find((entry) => entry.id === values[2])
      if (line) {
        line.rental_days = values[0]
        line.line_total_minor = values[1]
      }
      return
    }

    if (sql.includes('INSERT INTO order_pricing_snapshots')) {
      this.pricingSnapshots.push({
        id: values[0],
        order_id: values[1],
        subtotal_minor: values[2],
        tax_minor: values[3],
        total_minor: values[4],
        currency_code: values[5],
        pricing_json: values[6],
        policy_json: values[7],
        created_at: '2026-03-20T12:00:00.000Z',
      })
      return
    }

    if (sql.includes('INSERT INTO order_timeline')) {
      this.timeline.push({
        id: values[0],
        order_id: values[1],
        event_type: values[2],
        summary: values[3],
        actor_id: values[4],
        metadata_json: values[5],
        created_at: '2026-03-20T12:00:00.000Z',
      })
      return
    }

    if (sql.includes('UPDATE orders') && sql.includes('scheduled_start_at = ?')) {
      const order = this.orders.get(values[5] as string)
      if (order) {
        order.scheduled_start_at = values[0]
        order.scheduled_end_at = values[1]
        order.subtotal_minor = values[2]
        order.tax_minor = values[3]
        order.total_minor = values[4]
      }
      return
    }

    if (sql.includes('UPDATE orders') && sql.includes('payment_status = COALESCE')) {
      const order = this.orders.get(values[6] as string)
      if (order) {
        order.status = values[0]
        order.payment_status = values[1] ?? order.payment_status
        order.paid_at = values[2] ?? order.paid_at
        order.fulfilled_at = values[3] ?? order.fulfilled_at
        order.cancelled_at = values[4] ?? order.cancelled_at
        order.refunded_at = values[5] ?? order.refunded_at
      }
      return
    }

    if (sql.includes('INSERT INTO order_reschedules')) {
      return
    }

    if (sql.includes('INSERT INTO order_cancellations')) {
      this.cancellations.push({
        id: values[0],
        order_id: values[1],
        cancellation_fee_minor: values[2],
        currency_code: values[3],
        reason: values[4],
        policy_json: values[5],
        created_at: '2026-03-20T12:00:00.000Z',
      })
      return
    }

    if (sql.includes('INSERT INTO fulfillment_tickets')) {
      this.tickets.push({
        id: values[0],
        order_id: values[1],
        ticket_number: values[2],
        status: values[3],
        created_at: '2026-03-20T12:00:00.000Z',
        ready_at: values[5],
        issued_at: null,
        closed_at: null,
        voided_at: null,
      })
      return
    }

    if (sql.includes('INSERT INTO inventory_allocations')) {
      this.allocations.push({
        id: this.allocationId++,
        order_id: values[0],
        order_line_id: values[1],
        ticket_id: values[2],
        item_id: values[3],
        source_bin_id: values[4],
        requested_quantity: values[5],
        allocated_quantity: values[6],
        status: values[7],
      })
      return
    }
  }

  async transaction<T>(handler: (executor: FakeOrdersDatabase) => Promise<T>): Promise<T> {
    return handler(this)
  }

  seedEncryptedContact(secret: string) {
    const customer = this.customers.get('customer_seed_1')

    if (!customer) {
      return
    }

    customer.email_encrypted = encryptSensitiveValue(secret, 'alex@customer.local')
    customer.phone_encrypted = encryptSensitiveValue(secret, '+1-555-000-0100')
  }

  getPrivacyAccessLogs() {
    return this.privacyAccessLogs
  }

  seedOrder(input: {
    id: string
    order_number: string
    customer_id?: string
    status: string
    payment_status: string
    scheduled_start_at: string
    scheduled_end_at: string
    total_minor: number
    created_at: string
    created_by?: string
  }) {
    this.orders.set(input.id, {
      id: input.id,
      order_number: input.order_number,
      customer_id: input.customer_id ?? 'customer_seed_1',
      status: input.status,
      payment_status: input.payment_status,
      scheduled_start_at: input.scheduled_start_at,
      scheduled_end_at: input.scheduled_end_at,
      notes: null,
      currency_code: 'USD',
      subtotal_minor: input.total_minor,
      tax_minor: 0,
      total_minor: input.total_minor,
      paid_at: input.payment_status === 'paid' ? input.created_at : null,
      fulfilled_at: null,
      cancelled_at: null,
      refunded_at: null,
      created_by: input.created_by ?? 'user_bootstrap_admin',
      created_at: input.created_at,
      updated_at: input.created_at,
    })
    this.orderLines.push({
      id: this.lineId++,
      order_id: input.id,
      item_id: 'item_portable_ac',
      quantity: 2,
      unit_rate_minor: 4500,
      rental_days: 4,
      line_total_minor: input.total_minor,
      description: null,
    })
    this.pricingSnapshots.push({
      id: `pricing_${input.id}`,
      order_id: input.id,
      subtotal_minor: input.total_minor,
      tax_minor: 0,
      total_minor: input.total_minor,
      currency_code: 'USD',
      pricing_json: JSON.stringify([
        {
          item_id: 'item_portable_ac',
          item_name: 'Portable Air Conditioner',
          quantity: 2,
          unit_rate_minor: 4500,
          rental_days: 4,
          line_total_minor: input.total_minor,
        },
      ]),
      policy_json: JSON.stringify({
        tax_rate_percent: 8,
        reschedule_cutoff_hours: 24,
        cancellation_free_window_minutes: 15,
        cancellation_fee_percent: 10,
        cancellation_fee_cap_minor: 5000,
      }),
      created_at: input.created_at,
    })
  }

  seedCustomer(input: {
    id: string
    customer_number: string
    display_name: string
    created_at: string
    created_by: string
  }) {
    this.customers.set(input.id, {
      id: input.id,
      customer_number: input.customer_number,
      display_name: input.display_name,
      company_name: null,
      email_encrypted: null,
      email_masked: `${input.display_name.toLowerCase().replace(/\s+/g, '.')}@masked.local`,
      phone_encrypted: null,
      phone_masked: '***-***-9999',
      notes: null,
      created_by: input.created_by,
      created_at: input.created_at,
    })
  }
}

const config = {
  privacy: {
    fieldEncryptionKey: 'test-key',
  },
} as never

describe('orders service', () => {
  it('creates an awaiting-payment order with a persisted pricing snapshot', async () => {
    const database = new FakeOrdersDatabase()

    const detail = await createOrder(
      { config, database: database as never, now: () => new Date('2026-03-20T12:00:00.000Z') },
      'user_bootstrap_admin',
      'req_orders_1',
      {
        customer_id: 'customer_seed_1',
        scheduled_start_at: '2026-03-25T09:00:00.000Z',
        scheduled_end_at: '2026-03-29T09:00:00.000Z',
        lines: [{ item_id: 'item_portable_ac', quantity: 2 }],
        notes: 'Customer pickup',
      },
    )

    expect(detail.status).toBe('awaiting_payment')
    expect(detail.pricing_snapshot.total_minor).toBe(38880)
    expect(detail.timeline[0]?.event_type).toBe('order.created')
  })

  it('blocks reschedules inside the final 24 hours', async () => {
    const database = new FakeOrdersDatabase()
    database.seedOrder({
      id: 'order_cutoff',
      order_number: 'ORD-CUTOFF',
      status: 'paid',
      payment_status: 'paid',
      scheduled_start_at: '2026-03-22T09:00:00.000Z',
      scheduled_end_at: '2026-03-26T09:00:00.000Z',
      total_minor: 36000,
      created_at: '2026-03-20T12:00:00.000Z',
    })

    await expect(
      rescheduleOrder(
        { config, database: database as never, now: () => new Date('2026-03-21T12:30:00.000Z') },
        'user_bootstrap_admin',
        'req_orders_2',
        'order_cutoff',
        {
          new_start_at: '2026-03-23T09:00:00.000Z',
          new_end_at: '2026-03-27T09:00:00.000Z',
          reason: 'Customer requested delay',
        },
      ),
    ).rejects.toMatchObject({
      code: 'RESCHEDULE_WINDOW_CLOSED',
      status: 409,
    })
  })

  it('limits warehouse order reads to fulfillment-relevant records and hides other order details', async () => {
    const database = new FakeOrdersDatabase()
    database.seedCustomer({
      id: 'customer_seed_2',
      customer_number: 'CUS-SEED-2',
      display_name: 'Jordan Lee',
      created_at: '2026-03-21T09:00:00.000Z',
      created_by: 'user_customer_service_2',
    })
    database.seedOrder({
      id: 'order_paid_visible',
      order_number: 'ORD-VISIBLE',
      customer_id: 'customer_seed_1',
      status: 'paid',
      payment_status: 'paid',
      scheduled_start_at: '2026-03-25T09:00:00.000Z',
      scheduled_end_at: '2026-03-27T09:00:00.000Z',
      total_minor: 20000,
      created_at: '2026-03-20T12:00:00.000Z',
      created_by: 'user_customer_service_1',
    })
    database.seedOrder({
      id: 'order_refunded_hidden',
      order_number: 'ORD-HIDDEN',
      customer_id: 'customer_seed_2',
      status: 'refunded',
      payment_status: 'refunded',
      scheduled_start_at: '2026-03-28T09:00:00.000Z',
      scheduled_end_at: '2026-03-30T09:00:00.000Z',
      total_minor: 12000,
      created_at: '2026-03-21T12:00:00.000Z',
      created_by: 'user_customer_service_2',
    })

    const actor = { userId: 'user_warehouse_1', roles: ['warehouse_clerk'] }
    const customers = await getCustomers({ config, database: database as never }, actor)
    const orders = await getOrders({ config, database: database as never }, actor)

    expect(customers.map((customer) => customer.id)).toEqual(['customer_seed_1'])
    expect(orders.map((order) => order.id)).toEqual(['order_paid_visible'])

    await expect(getOrderDetail({ config, database: database as never }, actor, 'order_refunded_hidden')).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    })
  })

  it('lets customer service refund only orders they created', async () => {
    const database = new FakeOrdersDatabase()
    database.seedOrder({
      id: 'order_owned',
      order_number: 'ORD-OWNED',
      status: 'paid',
      payment_status: 'paid',
      scheduled_start_at: '2026-03-25T09:00:00.000Z',
      scheduled_end_at: '2026-03-27T09:00:00.000Z',
      total_minor: 20000,
      created_at: '2026-03-20T12:00:00.000Z',
      created_by: 'user_customer_service_1',
    })
    database.seedOrder({
      id: 'order_other_agent',
      order_number: 'ORD-OTHER',
      status: 'paid',
      payment_status: 'paid',
      scheduled_start_at: '2026-03-26T09:00:00.000Z',
      scheduled_end_at: '2026-03-28T09:00:00.000Z',
      total_minor: 18000,
      created_at: '2026-03-20T12:00:00.000Z',
      created_by: 'user_customer_service_2',
    })

    const actor = { userId: 'user_customer_service_1', roles: ['customer_service_agent'] }

    const ownedRefund = await refundOrder(
      { config, database: database as never, now: () => new Date('2026-03-22T12:00:00.000Z') },
      actor,
      actor.userId,
      'req_orders_6',
      'order_owned',
      { reason: 'Approved return correction' },
    )

    expect(ownedRefund.status).toBe('refunded')

    await expect(refundOrder(
      { config, database: database as never, now: () => new Date('2026-03-22T12:00:00.000Z') },
      actor,
      actor.userId,
      'req_orders_7',
      'order_other_agent',
      { reason: 'Attempted out-of-scope refund' },
    )).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    })
  })

  it('caps cancellation fees at fifty dollars after the free window closes', async () => {
    const database = new FakeOrdersDatabase()
    database.seedOrder({
      id: 'order_cancel_fee',
      order_number: 'ORD-CANCEL',
      status: 'paid',
      payment_status: 'paid',
      scheduled_start_at: '2026-03-25T09:00:00.000Z',
      scheduled_end_at: '2026-03-29T09:00:00.000Z',
      total_minor: 100000,
      created_at: '2026-03-20T12:00:00.000Z',
    })

    const result = await cancelOrder(
      { config, database: database as never, now: () => new Date('2026-03-22T12:00:00.000Z') },
      'user_bootstrap_admin',
      'req_orders_3',
      'order_cancel_fee',
      'Customer no longer needs the rental',
    )

    expect(result.status).toBe('cancelled')
    expect(result.cancellation_fee.amount_minor).toBe(5000)
    expect(result.refundable_balance.amount_minor).toBe(95000)
  })

  it('waives cancellation fees within the first fifteen minutes', async () => {
    const database = new FakeOrdersDatabase()
    database.seedOrder({
      id: 'order_cancel_free',
      order_number: 'ORD-CANCEL-FREE',
      status: 'paid',
      payment_status: 'paid',
      scheduled_start_at: '2026-03-25T09:00:00.000Z',
      scheduled_end_at: '2026-03-29T09:00:00.000Z',
      total_minor: 20000,
      created_at: '2026-03-20T12:00:00.000Z',
      created_by: 'user_customer_service_1',
    })

    const result = await cancelOrder(
      { config, database: database as never, now: () => new Date('2026-03-20T12:10:00.000Z') },
      'user_customer_service_1',
      'req_orders_8',
      'order_cancel_free',
      'Immediate cancellation inside the grace window',
    )

    expect(result.cancellation_fee.amount_minor).toBe(0)
    expect(result.refundable_balance.amount_minor).toBe(20000)
  })

  it('reschedules a paid order successfully outside the cutoff window', async () => {
    const database = new FakeOrdersDatabase()
    database.seedOrder({
      id: 'order_reschedule_ok',
      order_number: 'ORD-RESCHEDULE-OK',
      status: 'paid',
      payment_status: 'paid',
      scheduled_start_at: '2026-03-28T09:00:00.000Z',
      scheduled_end_at: '2026-03-30T09:00:00.000Z',
      total_minor: 18000,
      created_at: '2026-03-20T12:00:00.000Z',
      created_by: 'user_customer_service_1',
    })

    const result = await rescheduleOrder(
      { config, database: database as never, now: () => new Date('2026-03-21T12:00:00.000Z') },
      'user_customer_service_1',
      'req_orders_9',
      'order_reschedule_ok',
      {
        new_start_at: '2026-04-01T09:00:00.000Z',
        new_end_at: '2026-04-04T09:00:00.000Z',
        reason: 'Customer shifted delivery to next week',
      },
    )

    expect(result.status).toBe('paid')

    const detail = await getOrderDetail(
      { config, database: database as never },
      { userId: 'user_customer_service_1', roles: ['customer_service_agent'] },
      'order_reschedule_ok',
    )

    expect(detail.scheduled_start_at).toBe('2026-04-01 09:00:00')
    expect(detail.pricing_snapshot.lines[0]?.rental_days).toBe(3)
  })

  it('rejects invalid, over-limit, and duplicate refunds', async () => {
    const database = new FakeOrdersDatabase()
    database.seedOrder({
      id: 'order_refund_bounds',
      order_number: 'ORD-REFUND-BOUNDS',
      status: 'paid',
      payment_status: 'paid',
      scheduled_start_at: '2026-03-25T09:00:00.000Z',
      scheduled_end_at: '2026-03-29T09:00:00.000Z',
      total_minor: 15000,
      created_at: '2026-03-20T12:00:00.000Z',
      created_by: 'user_customer_service_1',
    })
    const actor = { userId: 'user_billing_specialist_1', roles: ['billing_specialist'] }

    await expect(refundOrder(
      { config, database: database as never },
      actor,
      actor.userId,
      'req_orders_10',
      'order_refund_bounds',
      { amount_minor: 0, reason: 'Zero refund' },
    )).rejects.toMatchObject({ status: 422, code: 'VALIDATION_ERROR' })

    await expect(refundOrder(
      { config, database: database as never },
      actor,
      actor.userId,
      'req_orders_11',
      'order_refund_bounds',
      { amount_minor: 20000, reason: 'Over refund' },
    )).rejects.toMatchObject({ status: 422, code: 'VALIDATION_ERROR' })

    const firstRefund = await refundOrder(
      { config, database: database as never },
      actor,
      actor.userId,
      'req_orders_12',
      'order_refund_bounds',
      { reason: 'Full approved refund' },
    )

    expect(firstRefund.status).toBe('refunded')

    await expect(refundOrder(
      { config, database: database as never },
      actor,
      actor.userId,
      'req_orders_13',
      'order_refund_bounds',
      { reason: 'Duplicate refund attempt' },
    )).rejects.toMatchObject({ status: 409, code: 'STATE_TRANSITION_BLOCKED' })
  })

  it('rejects fulfillment ticket creation when live stock is insufficient', async () => {
    const database = new FakeOrdersDatabase()
    database.seedOrder({
      id: 'order_ticket_shortfall',
      order_number: 'ORD-TICKET',
      status: 'paid',
      payment_status: 'paid',
      scheduled_start_at: '2026-03-25T09:00:00.000Z',
      scheduled_end_at: '2026-03-29T09:00:00.000Z',
      total_minor: 36000,
      created_at: '2026-03-20T12:00:00.000Z',
    })

    await expect(
      createFulfillmentTicketForOrder(
        { config, database: database as never, now: () => new Date('2026-03-20T12:00:00.000Z') },
        'user_bootstrap_admin',
        'req_orders_4',
        'order_ticket_shortfall',
      ),
    ).rejects.toMatchObject({
      code: 'INSUFFICIENT_STOCK',
      status: 409,
    })
  })

  it('reveals protected contact values and records a privacy access log', async () => {
    const database = new FakeOrdersDatabase()
    database.seedOrder({
      id: 'order_privacy_1',
      order_number: 'ORD-PRIVACY',
      status: 'paid',
      payment_status: 'paid',
      scheduled_start_at: '2026-03-25T09:00:00.000Z',
      scheduled_end_at: '2026-03-29T09:00:00.000Z',
      total_minor: 36000,
      created_at: '2026-03-20T12:00:00.000Z',
    })
    database.seedEncryptedContact('test-key')

    const result = await revealCustomerContact(
      { config, database: database as never },
      'user_bootstrap_admin',
      'req_orders_5',
      'order_privacy_1',
      'Customer requested a direct delivery confirmation call',
    )

    expect(result).toEqual({
      customer_id: 'customer_seed_1',
      email: 'alex@customer.local',
      phone: '+1-555-000-0100',
    })
    expect(database.getPrivacyAccessLogs()).toEqual([
      expect.objectContaining({
        actor_id: 'user_bootstrap_admin',
        resource_type: 'customer_contact',
        resource_id: 'customer_seed_1',
        field_group: 'customer_contact',
        reason: 'Customer requested a direct delivery confirmation call',
        correlation_id: 'req_orders_5',
      }),
    ])
  })

  it('does not leak encrypted contact fields in scoped order detail responses', async () => {
    const database = new FakeOrdersDatabase()
    database.seedOrder({
      id: 'order_detail_masked',
      order_number: 'ORD-DETAIL-MASKED',
      status: 'paid',
      payment_status: 'paid',
      scheduled_start_at: '2026-03-25T09:00:00.000Z',
      scheduled_end_at: '2026-03-29T09:00:00.000Z',
      total_minor: 36000,
      created_at: '2026-03-20T12:00:00.000Z',
      created_by: 'user_customer_service_1',
    })
    database.seedEncryptedContact('test-key')

    const detail = await getOrderDetail(
      { config, database: database as never },
      { userId: 'user_billing_specialist_1', roles: ['billing_specialist'] },
      'order_detail_masked',
    )

    expect(detail.customer).toMatchObject({
      id: 'customer_seed_1',
      email_masked: 'al***@customer.local',
      phone_masked: '***-***-0100',
    })
    expect(detail.customer).not.toHaveProperty('email_encrypted')
    expect(detail.customer).not.toHaveProperty('phone_encrypted')
  })
})
