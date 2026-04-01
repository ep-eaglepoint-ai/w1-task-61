import { createHash, createHmac, randomBytes } from 'node:crypto'

import bcrypt from 'bcryptjs'

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}

export function createOpaqueToken(byteLength = 32): string {
  return randomBytes(byteLength).toString('base64url')
}

export function hashValue(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

export function signRequestPayload(
  accessToken: string,
  method: string,
  path: string,
  timestamp: string,
  nonce: string,
  body: unknown,
): string {
  const payload = [method.toUpperCase(), path, timestamp, nonce, JSON.stringify(body ?? {})].join('\n')

  return createHmac('sha256', accessToken).update(payload).digest('hex')
}
