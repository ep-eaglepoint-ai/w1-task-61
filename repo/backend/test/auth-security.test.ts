import { describe, expect, it, vi } from 'vitest'

import { loadConfig } from '../src/config.js'
import { requireAuth, requirePermission } from '../src/modules/auth/middleware.js'
import { signRequestPayload } from '../src/modules/auth/crypto.js'
import { validateCsrfCookiePair, validateSignedRequest } from '../src/modules/auth/service.js'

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

const config = loadConfig()

describe('auth middleware and signed-request enforcement', () => {
  it('rejects unauthenticated requests without a bearer token', async () => {
    const middleware = requireAuth(config, {} as never)
    const ctx = {
      get: vi.fn(() => ''),
      state: {},
    } as never

    await expect(middleware(ctx, async () => undefined)).rejects.toMatchObject({
      status: 401,
      code: 'AUTH_REQUIRED',
    })
  })

  it('rejects unauthorized requests without the required permission', async () => {
    const middleware = requirePermission('privacy.read_unmasked')
    const ctx = {
      state: {
        auth: {
          permissions: ['orders.read'],
        },
      },
    } as never

    await expect(middleware(ctx, async () => undefined)).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    })
  })

  it('rejects signed writes when signature headers are missing', async () => {
    const context = {
      config,
      database: { execute: vi.fn() },
    } as never
    const ctx = {
      state: {
        auth: {
          userId: 'user_1',
          sessionId: 'sess_1',
          accessToken: 'access-token',
          csrfTokenHash: 'csrf-hash',
        },
      },
      get: vi.fn(() => ''),
      method: 'POST',
      path: '/api/v1/orders/order_1/mark-paid',
      request: {
        body: {},
      },
    } as never

    await expect(validateSignedRequest(context, ctx)).rejects.toMatchObject({
      status: 401,
      code: 'REQUEST_SIGNATURE_INVALID',
    })
  })

  it('rejects requests when the CSRF header is missing or mismatched', () => {
    const context = { config, database: {} as never }
    const baseCtx = {
      cookies: {
        get: vi.fn(() => 'csrf-cookie'),
      },
      get: vi.fn(() => ''),
      state: {
        auth: {
          csrfTokenHash: 'hashed-value',
        },
      },
    }

    expect(() => validateCsrfCookiePair(context as never, baseCtx as never)).toThrowError(expect.objectContaining({ code: 'CSRF_INVALID' }))

    const mismatchCtx = {
      ...baseCtx,
      get: vi.fn(() => 'csrf-header-other'),
    }

    expect(() => validateCsrfCookiePair(context as never, mismatchCtx as never)).toThrowError(expect.objectContaining({ code: 'CSRF_INVALID' }))
  })

  it('rejects signed writes when the payload signature does not match', async () => {
    const context = {
      config,
      database: { execute: vi.fn() },
    } as never
    const timestamp = Date.now().toString()
    const ctx = {
      state: {
        auth: {
          userId: 'user_1',
          sessionId: 'sess_1',
          accessToken: 'access-token',
          csrfTokenHash: 'csrf-hash',
        },
      },
      get: vi.fn((header: string) => {
        if (header === 'X-LeaseOps-Nonce') return 'nonce-1'
        if (header === 'X-LeaseOps-Timestamp') return timestamp
        if (header === 'X-LeaseOps-Signature') return 'invalid-signature'
        return ''
      }),
      method: 'POST',
      path: '/api/v1/orders/order_1/mark-paid',
      request: {
        body: { reason: 'test' },
      },
    } as never

    await expect(validateSignedRequest(context, ctx)).rejects.toMatchObject({
      status: 401,
      code: 'REQUEST_SIGNATURE_INVALID',
    })
  })

  it('detects replay attempts when a nonce is reused', async () => {
    const database = {
      execute: vi.fn().mockRejectedValue(new Error('duplicate key')),
    }
    const context = {
      config,
      database,
    } as never
    const timestamp = Date.now().toString()
    const nonce = 'nonce-1'
    const body = { reason: 'test' }
    const signature = signRequestPayload('access-token', 'POST', '/api/v1/orders/order_1/mark-paid', timestamp, nonce, body)
    const ctx = {
      state: {
        auth: {
          userId: 'user_1',
          sessionId: 'sess_1',
          accessToken: 'access-token',
          csrfTokenHash: 'csrf-hash',
        },
      },
      get: vi.fn((header: string) => {
        if (header === 'X-LeaseOps-Nonce') return nonce
        if (header === 'X-LeaseOps-Timestamp') return timestamp
        if (header === 'X-LeaseOps-Signature') return signature
        return ''
      }),
      method: 'POST',
      path: '/api/v1/orders/order_1/mark-paid',
      request: {
        body,
      },
    } as never

    await expect(validateSignedRequest(context, ctx)).rejects.toMatchObject({
      status: 409,
      code: 'REQUEST_REPLAY_DETECTED',
    })
  })

  it('accepts a valid signed write and stores the nonce', async () => {
    const database = {
      execute: vi.fn().mockResolvedValue(undefined),
    }
    const context = {
      config,
      database,
    } as never
    const timestamp = Date.now().toString()
    const nonce = 'nonce-success'
    const body = { reason: 'valid request' }
    const signature = signRequestPayload('access-token', 'POST', '/api/v1/orders/order_1/mark-paid', timestamp, nonce, body)
    const ctx = {
      state: {
        auth: {
          userId: 'user_1',
          sessionId: 'sess_1',
          accessToken: 'access-token',
          csrfTokenHash: 'csrf-hash',
        },
      },
      get: vi.fn((header: string) => {
        if (header === 'X-LeaseOps-Nonce') return nonce
        if (header === 'X-LeaseOps-Timestamp') return timestamp
        if (header === 'X-LeaseOps-Signature') return signature
        return ''
      }),
      method: 'POST',
      path: '/api/v1/orders/order_1/mark-paid',
      request: {
        body,
      },
    } as never

    await expect(validateSignedRequest(context, ctx)).resolves.toBeUndefined()
    expect(database.execute).toHaveBeenCalled()
  })
})
