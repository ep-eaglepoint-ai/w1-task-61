import { describe, expect, it } from 'vitest'

import { HttpError } from '../src/lib/http-error.js'
import { validatePasswordPolicy } from '../src/modules/auth/password-policy.js'

const validPassword = process.env.TEST_POLICY_VALID_PASSWORD ?? 'StrongPassword123!'

describe('password policy', () => {
  it('accepts a strong password', () => {
    expect(() => validatePasswordPolicy(validPassword)).not.toThrow()
  })

  it('rejects weak passwords with validation details', () => {
    try {
      validatePasswordPolicy('weak')
    } catch (error) {
      expect(error).toBeInstanceOf(HttpError)
      expect((error as HttpError).code).toBe('VALIDATION_ERROR')
      expect((error as HttpError).details?.failures).toContain('minimum_length')
      return
    }

    throw new Error('Expected password policy validation to fail.')
  })
})
