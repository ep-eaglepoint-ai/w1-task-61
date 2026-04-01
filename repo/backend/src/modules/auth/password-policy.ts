import { HttpError } from '../../lib/http-error.js'

export function validatePasswordPolicy(password: string): void {
  const failures: string[] = []

  if (password.length < 12) {
    failures.push('minimum_length')
  }

  if (!/[A-Z]/.test(password)) {
    failures.push('uppercase_required')
  }

  if (!/[a-z]/.test(password)) {
    failures.push('lowercase_required')
  }

  if (!/[0-9]/.test(password)) {
    failures.push('number_required')
  }

  if (!/[^A-Za-z0-9]/.test(password)) {
    failures.push('symbol_required')
  }

  if (failures.length > 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Password does not meet policy requirements.', {
      failures,
    })
  }
}
