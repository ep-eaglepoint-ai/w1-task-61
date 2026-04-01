import { afterEach, describe, expect, it, vi } from 'vitest'

import { sanitizeLogPayload, writeStructuredLog } from '../src/lib/logger.js'

describe('structured logger redaction', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('redacts secrets and masks direct identifiers', () => {
    expect(sanitizeLogPayload({
      password: 'StrongPassword123!',
      access_token: 'token-value',
      actor_email: 'operator@leaseops.local',
      actor_phone: '+1 (555) 000-1234',
      nested: {
        refresh_token: 'refresh-token',
      },
    })).toEqual({
      password: '[REDACTED]',
      access_token: '[REDACTED]',
      actor_email: 'op***@leaseops.local',
      actor_phone: '***-***-1234',
      nested: {
        refresh_token: '[REDACTED]',
      },
    })
  })

  it('writes structured JSON logs without leaking redacted values', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined)

    writeStructuredLog('info', 'application', 'Request completed.', {
      action: 'request.completed',
      password: 'StrongPassword123!',
      actor_email: 'operator@leaseops.local',
    })

    const serialized = infoSpy.mock.calls[0]?.[0]
    expect(typeof serialized).toBe('string')
    expect(serialized).toContain('Request completed.')
    expect(serialized).toContain('[REDACTED]')
    expect(serialized).not.toContain('StrongPassword123!')
    expect(serialized).toContain('op***@leaseops.local')
  })
})
