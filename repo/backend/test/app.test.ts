import request from 'supertest'
import { describe, expect, it } from 'vitest'

import { createApp } from '../src/app.js'
import { loadConfig } from '../src/config.js'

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

const app = createApp(loadConfig())

describe('backend scaffold', () => {
  it('returns health payload', async () => {
    const response = await request(app.callback()).get('/api/v1/health')

    expect(response.status).toBe(200)
    expect(response.body.data.status).toBe('ok')
    expect(response.body.data.environment).toBe('test')
    expect(['up', 'down']).toContain(response.body.data.checks.database)
  })

  it('returns bootstrap metadata', async () => {
    const response = await request(app.callback()).get('/api/v1/system/bootstrap')

    expect(response.status).toBe(200)
    expect(response.body.data.app_name).toContain('LeaseOps')
    expect(response.body.data.modules.length).toBeGreaterThan(0)
    expect(response.body.data.runtime_policy.env_files_allowed).toBe(false)
  })

  it('returns structured not found responses', async () => {
    const response = await request(app.callback()).get('/api/v1/missing-route')

    expect(response.status).toBe(404)
    expect(response.body.error.code).toBe('NOT_FOUND')
  })

  it('sets baseline security headers', async () => {
    const response = await request(app.callback()).get('/api/v1/health')

    expect(response.headers['x-content-type-options']).toBe('nosniff')
    expect(response.headers['x-frame-options']).toBe('DENY')
  })
})
