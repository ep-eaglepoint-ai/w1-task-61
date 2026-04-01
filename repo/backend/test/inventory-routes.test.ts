import request from 'supertest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const authState = vi.hoisted(() => ({
  value: {
    userId: 'user_1',
    username: 'warehouse.1',
    displayName: 'Warehouse User',
    roles: ['warehouse_clerk'],
    permissions: ['inventory.read'],
    sessionId: 'sess_1',
    accessToken: 'access-token',
    csrfTokenHash: 'csrf-hash',
  },
}))

const inventoryServiceMocks = vi.hoisted(() => ({
  createInventoryMovement: vi.fn(),
  getBalances: vi.fn(),
  getItems: vi.fn(),
  getLedgerHistory: vi.fn(),
  getLocationTree: vi.fn(),
  getPointInTimeBalance: vi.fn(),
  getScopedSnapshots: vi.fn(),
  getSnapshotDetail: vi.fn(),
  resolveInventoryScan: vi.fn(),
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

vi.mock('../src/modules/jobs/service.js', () => ({
  runInventorySnapshotOverride: vi.fn(),
}))

vi.mock('../src/modules/inventory/service.js', () => inventoryServiceMocks)

import { loadConfig } from '../src/config.js'
import { createInventoryRouter } from '../src/routes/inventory.js'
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

describe('inventory routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.value.permissions = ['inventory.read', 'inventory.snapshot.read']
    inventoryServiceMocks.resolveInventoryScan.mockResolvedValue({
      result: 'matched',
      parsed_kind: 'barcode',
      normalized_value: '0012345678905',
      matches: [
        {
          item_id: 'item_portable_ac',
          sku: 'RENT-AC-01',
          item_name: 'Portable Air Conditioner',
          tracking_mode: 'standard',
          unit_of_measure: 'ea',
          matched_by: 'barcode',
          matched_value: '0012345678905',
        },
      ],
    })
    inventoryServiceMocks.getSnapshotDetail.mockResolvedValue({
      id: 'snapshot_1',
      created_at: '2026-04-01T08:30:00Z',
      created_by: 'user_bootstrap_admin',
      line_count: 1,
      lines: [],
    })
    inventoryServiceMocks.getPointInTimeBalance.mockResolvedValue([
      {
        item_id: 'item_portable_ac',
        item_name: 'Portable Air Conditioner',
        sku: 'RENT-AC-01',
        warehouse_id: 'warehouse_1',
        warehouse_name: 'Main Warehouse',
        zone_id: 'zone_1',
        zone_name: 'Zone A',
        bin_id: 'bin_a01',
        bin_name: 'A01',
        status: 'issued',
        tracking_key: 'default',
        quantity: 2,
        as_of: '2026-04-01T10:00:00.000Z',
      },
    ])
  })

  it('returns scan results through the HTTP contract', async () => {
    const app = createRouteTestApp(createInventoryRouter(loadConfig(), {} as never))

    const response = await request(app.callback())
      .post('/inventory/scan')
      .send({ scan_input: ']C10012345678905' })

    expect(response.status).toBe(200)
    expect(response.body.data).toMatchObject({ result: 'matched', parsed_kind: 'barcode' })
  })

  it('rejects scan requests with missing payload fields', async () => {
    const app = createRouteTestApp(createInventoryRouter(loadConfig(), {} as never))

    const response = await request(app.callback())
      .post('/inventory/scan')
      .send({})

    expect(response.status).toBe(422)
    expect(response.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('rejects scan requests for callers without inventory read permission', async () => {
    authState.value.permissions = []
    const app = createRouteTestApp(createInventoryRouter(loadConfig(), {} as never))

    const response = await request(app.callback())
      .post('/inventory/scan')
      .send({ scan_input: 'SKU:RENT-AC-01' })

    expect(response.status).toBe(403)
    expect(response.body.error.code).toBe('FORBIDDEN')
  })

  it('returns scoped snapshot detail and point-in-time reconstruction payloads', async () => {
    const app = createRouteTestApp(createInventoryRouter(loadConfig(), {} as never))

    const [snapshotResponse, pointInTimeResponse] = await Promise.all([
      request(app.callback()).get('/inventory/snapshots/snapshot_1'),
      request(app.callback()).get('/inventory/point-in-time-balance?as_of=2026-04-01T10:00:00.000Z'),
    ])

    expect(snapshotResponse.status).toBe(200)
    expect(snapshotResponse.body.data).toMatchObject({ id: 'snapshot_1', line_count: 1 })
    expect(pointInTimeResponse.status).toBe(200)
    expect(pointInTimeResponse.body.data[0]).toMatchObject({ status: 'issued', quantity: 2 })
  })

  it('requires as_of when requesting point-in-time reconstruction', async () => {
    const app = createRouteTestApp(createInventoryRouter(loadConfig(), {} as never))

    const response = await request(app.callback()).get('/inventory/point-in-time-balance')

    expect(response.status).toBe(422)
    expect(response.body.error.code).toBe('VALIDATION_ERROR')
  })
})
