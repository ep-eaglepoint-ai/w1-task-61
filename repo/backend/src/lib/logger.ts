import { maskEmail, maskPhone } from './sensitive.js'

type LogLevel = 'info' | 'warn' | 'error'
type LogCategory = 'application' | 'audit' | 'privacy' | 'job'

const fullRedactionKey = /(password|secret|token|signature|authorization|cookie|otp|totp|recovery|credential)/i
const maskedEmailKey = /email/i
const maskedPhoneKey = /(phone|mobile|telephone)/i

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function sanitizeValue(key: string, value: unknown): unknown {
  if (value == null) {
    return value
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(key, item))
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([childKey, childValue]) => [childKey, sanitizeValue(childKey, childValue)]))
  }

  if (typeof value === 'string') {
    if (fullRedactionKey.test(key)) {
      return '[REDACTED]'
    }

    if (maskedEmailKey.test(key) && value.includes('@')) {
      return maskEmail(value)
    }

    if (maskedPhoneKey.test(key)) {
      return maskPhone(value)
    }
  }

  return value
}

export function sanitizeLogPayload(payload: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!payload) {
    return undefined
  }

  return Object.fromEntries(Object.entries(payload).map(([key, value]) => [key, sanitizeValue(key, value)]))
}

export function writeStructuredLog(
  level: LogLevel,
  category: LogCategory,
  message: string,
  payload?: Record<string, unknown>,
): void {
  const event = {
    timestamp: new Date().toISOString(),
    level,
    service: 'leaseops-backend',
    category,
    message,
    ...sanitizeLogPayload(payload),
  }

  const serialized = JSON.stringify(event)

  if (level === 'error') {
    console.error(serialized)
    return
  }

  if (level === 'warn') {
    console.warn(serialized)
    return
  }

  console.info(serialized)
}

export const logger = {
  info(message: string, payload?: Record<string, unknown>) {
    writeStructuredLog('info', 'application', message, payload)
  },
  warn(message: string, payload?: Record<string, unknown>) {
    writeStructuredLog('warn', 'application', message, payload)
  },
  error(message: string, payload?: Record<string, unknown>) {
    writeStructuredLog('error', 'application', message, payload)
  },
  audit(message: string, payload?: Record<string, unknown>) {
    writeStructuredLog('info', 'audit', message, payload)
  },
  privacy(message: string, payload?: Record<string, unknown>) {
    writeStructuredLog('info', 'privacy', message, payload)
  },
  job(message: string, payload?: Record<string, unknown>) {
    writeStructuredLog('info', 'job', message, payload)
  },
} as const
