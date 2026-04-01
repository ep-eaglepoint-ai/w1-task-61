import { describe, expect, it } from 'vitest'

import { loadConfig } from '../src/config.js'
import { createAccessToken, verifyAccessToken } from '../src/modules/auth/tokens.js'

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

describe('auth tokens', () => {
  it('round-trips access token claims', async () => {
    const config = loadConfig()
    const token = await createAccessToken(config, {
      uid: 'user_1',
      sid: 'sess_1',
      type: 'access',
    })

    const claims = await verifyAccessToken(config, token)

    expect(claims.uid).toBe('user_1')
    expect(claims.sid).toBe('sess_1')
  })
})
