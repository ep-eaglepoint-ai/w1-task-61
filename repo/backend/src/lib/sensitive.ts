import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

function deriveKey(secret: string): Buffer {
  return createHash('sha256').update(secret).digest()
}

export function encryptSensitiveValue(secret: string, value: string): string {
  const normalizedValue = value.trim()

  if (!normalizedValue) {
    return ''
  }

  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', deriveKey(secret), iv)
  const encrypted = Buffer.concat([cipher.update(normalizedValue, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()

  return Buffer.concat([iv, tag, encrypted]).toString('base64')
}

export function decryptSensitiveValue(secret: string, value: string): string {
  const payload = Buffer.from(value, 'base64')
  const iv = payload.subarray(0, 12)
  const tag = payload.subarray(12, 28)
  const encrypted = payload.subarray(28)
  const decipher = createDecipheriv('aes-256-gcm', deriveKey(secret), iv)
  decipher.setAuthTag(tag)

  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
}

export function maskEmail(value: string): string {
  const normalizedValue = value.trim().toLowerCase()
  const [localPart, domain] = normalizedValue.split('@')

  if (!localPart || !domain) {
    return 'hidden'
  }

  if (localPart.length <= 2) {
    return `${localPart[0] ?? '*'}*@${domain}`
  }

  return `${localPart.slice(0, 2)}***@${domain}`
}

export function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '')

  if (digits.length < 4) {
    return '***'
  }

  return `***-***-${digits.slice(-4)}`
}
