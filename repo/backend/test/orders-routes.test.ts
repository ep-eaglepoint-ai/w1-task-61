import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const authState = vi.hoisted(() => ({
  value: {
    userId: 'user_1',
    username: 'csr.1',
    displayName: 'Customer Service User',
    roles: ['customer_service_agent'],
    permissions: ['orders.read', 'orders.create', 'privacy.read_unmasked'],
    sessionId: 'sess_1',
    accessToken: 'access-token',
    csrfTokenHash: 'csrf-hash',
  },
}))

const serviceMocks = vi.hoisted(() => ({
  cancelOrder: vi.fn(),
  createCustomer: vi.fn(),
  createFulfillmentTicketForOrder: vi.fn(),
  createOrder: vi.fn(),
  fulfillOrder: vi.fn(),
  getCustomers: vi.fn(),
  getOrderDetail: vi.fn(),
  getOrders: vi.fn(),
  getOrderTimeline: vi.fn(),
  markOrderPaid: vi.fn(),
  previewOrderPricing: vi.fn(),
  refundOrder: vi.fn(),
  rescheduleOrder: vi.fn(),
  revealCustomerContact: vi.fn(),
}))

vi.mock('../src/modules/auth/middleware.js', () => ({
  requireAuth: () => async (ctx: { state: { auth?: unknown } }, next: () => Promise<void>) => {
    ctx.state.auth = authState.value
    await next()
  },
  requireCsrf: () => async (_ctx: unknown, next: () => Promise<void>) => next(),
  requirePermission: (permissionKey: string) => async (_ctx: unknown, next: () => Promise<void>) => {
    if (!authState.value.permissions.includes(permissionKey)) {
      const { HttpError } = await import('../src/lib/http-error.js')
      throw new HttpError(403, 'FORBIDDEN', 'You do not have permission to perform this action.', { permission: permissionKey })
    }
    await next()
  },
  requireSignedRequest: () => async (_ctx: unknown, next: () => Promise<void>) => next(),
}))

vi.mock('../src/modules/orders/service.js', () => serviceMocks)

import { HttpError } from '../src/lib/http-error.js'
import { loadConfig } from '../src/config.js'
import { createOrdersRouter } from '../src/routes/orders.js'
import { createRouteTestApp } from './route-test-app.js'

process.env.APP_NAME ??= 'LeaseOps Inventory & Billing Management Suite'
process.env.NODE_ENV ??= 'test'
process.env.PORT ??= '3000'
process.env.APP_VERSION ??= '0.1.0-test'
process.env.DB_HOST ??= '127.0.0.1'
process.env.DB_PORT ??= '3306'
process.env.DB_USER ??= 'leaseops'
process.env.DB_PASSWORD ??= 'leaseops'
process.env.DB_NAME ??= 'leaseops'
process.env.APP_JWT_SECRET ??= 'test-secret'
process.env.TOTP_ISSUER ??= 'LeaseOps Test'
process.env.BOOTSTRAP_ADMIN_USERNAME ??= 'admin'
process.env.BOOTSTRAP_ADMIN_PASSWORD ??= 'StrongPassword123!'
process.env.BOOTSTRAP_ADMIN_DISPLAY_NAME ??= 'Admin User'
process.env.BOOTSTRAP_ADMIN_EMAIL ??= 'admin@leaseops.local'
process.env.FIELD_ENCRYPTION_KEY ??= 'test-field-key'

describe('orders routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.value.permissions = ['orders.read', 'orders.create', 'privacy.read_unmasked']
    serviceMocks.getOrders.mockResolvedValue([
      {
        id: 'order_1',
        order_number: 'ORD-100',
        customer_id: 'customer_1',
        customer_name: 'Alex Morgan',
        status: 'paid',
        payment_status: 'paid',
        scheduled_start_at: '2026-04-05T09:00:00Z',
        scheduled_end_at: '2026-04-07T09:00:00Z',
        total_minor: 15000,
        currency: 'USD',
        latest_ticket_status: null,
        created_at: '2026-04-01T09:00:00Z',
      },
      {
        id: 'order_2',
        order_number: 'ORD-101',
        customer_id: 'customer_2',
        customer_name: 'Jordan Lee',
        status: 'ticketed',
        payment_status: 'paid',
        scheduled_start_at: '2026-04-06T09:00:00Z',
        scheduled_end_at: '2026-04-08T09:00:00Z',
        total_minor: 21000,
        currency: 'USD',
        latest_ticket_status: 'ready',
        created_at: '2026-04-01T10:00:00Z',
      },
    ])
    serviceMocks.getOrderDetail.mockResolvedValue({
      id: 'order_2',
      order_number: 'ORD-101',
      customer: {
        id: 'customer_2',
        customer_number: 'CUS-2',
        display_name: 'Jordan Lee',
        company_name: null,
        email_masked: 'jo***@customer.local',
        phone_masked: '***-***-0100',
        notes: null,
        created_at: '2026-04-01T08:00:00Z',
      },
      status: 'ticketed',
      payment_status: 'paid',
      scheduled_start_at: '2026-04-06T09:00:00Z',
      scheduled_end_at: '2026-04-08T09:00:00Z',
      notes: null,
      currency: 'USD',
      pricing_snapshot: {
        id: 'pricing_2',
        subtotal_minor: 20000,
        tax_minor: 1000,
        total_minor: 21000,
        currency: 'USD',
        lines: [],
        policy: {
          tax_rate_percent: 5,
          reschedule_cutoff_hours: 24,
          cancellation_free_window_minutes: 15,
          cancellation_fee_percent: 10,
          cancellation_fee_cap_minor: 5000,
        },
        created_at: '2026-04-01T09:00:00Z',
      },
      ticket: null,
      timeline: [],
      refunds: [],
      created_at: '2026-04-01T10:00:00Z',
    })
  })

  it('returns paged order responses with route-level filtering and sorting', async () => {
    const app = createRouteTestApp(createOrdersRouter(loadConfig(), {} as never))

    const response = await request(app.callback())
      .get('/orders?page=1&page_size=1&status=ticketed&sort_by=created_at&sort_order=desc')

    expect(response.status).toBe(200)
    expect(response.body.data).toMatchObject({
      items: [expect.objectContaining({ id: 'order_2', status: 'ticketed' })],
      total: 1,
      page: 1,
      page_size: 1,
      total_pages: 1,
    })
  })

  it('returns order detail responses for the selected route resource', async () => {
    const app = createRouteTestApp(createOrdersRouter(loadConfig(), {} as never))

    const response = await request(app.callback()).get('/orders/order_2')

    expect(response.status).toBe(200)
    expect(response.body.data.order_number).toBe('ORD-101')
    expect(serviceMocks.getOrderDetail).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ userId: 'user_1' }), 'order_2')
  })

  it('returns not-found envelopes when the scoped service hides the order', async () => {
    serviceMocks.getOrderDetail.mockRejectedValue(new HttpError(404, 'NOT_FOUND', 'Order was not found.'))
    const app = createRouteTestApp(createOrdersRouter(loadConfig(), {} as never))

    const response = await request(app.callback()).get('/orders/order_hidden')

    expect(response.status).toBe(404)
    expect(response.body.error.code).toBe('NOT_FOUND')
  })

  it('rejects protected-contact reveals without the dedicated permission', async () => {
    authState.value.permissions = ['orders.read', 'orders.create']
    const app = createRouteTestApp(createOrdersRouter(loadConfig(), {} as never))

    const response = await request(app.callback())
      .post('/orders/order_2/reveal-contact')
      .send({ reason: 'Unauthorized reveal attempt' })

    expect(response.status).toBe(403)
    expect(response.body.error.code).toBe('FORBIDDEN')
  })
})
