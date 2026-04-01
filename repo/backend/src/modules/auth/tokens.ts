import { SignJWT, jwtVerify } from 'jose'

import type { AppConfig } from '../../config.js'

const encoder = new TextEncoder()

export interface AccessTokenClaims {
  uid: string
  sid: string
  type: 'access'
}

export interface AccessTokenInspection extends AccessTokenClaims {
  issued_at: number | null
  expires_at: number | null
}

export interface MfaTicketClaims {
  uid: string
  username: string
  type: 'mfa' | 'mfa_enroll'
}

function getJwtSecret(config: AppConfig): Uint8Array {
  return encoder.encode(config.auth.jwtSecret)
}

export async function createAccessToken(config: AppConfig, claims: AccessTokenClaims): Promise<string> {
  return new SignJWT({ ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${config.auth.accessTokenTtlMinutes}m`)
    .sign(getJwtSecret(config))
}

export async function verifyAccessToken(config: AppConfig, token: string): Promise<AccessTokenClaims> {
  const inspection = await inspectAccessToken(config, token)

  return {
    uid: inspection.uid,
    sid: inspection.sid,
    type: inspection.type,
  }
}

export async function inspectAccessToken(config: AppConfig, token: string): Promise<AccessTokenInspection> {
  const { payload } = await jwtVerify(token, getJwtSecret(config))

  if (payload.type !== 'access' || typeof payload.uid !== 'string' || typeof payload.sid !== 'string') {
    throw new Error('Invalid access token payload.')
  }

  return {
    uid: payload.uid,
    sid: payload.sid,
    type: 'access',
    issued_at: typeof payload.iat === 'number' ? payload.iat : null,
    expires_at: typeof payload.exp === 'number' ? payload.exp : null,
  }
}

export async function createMfaTicket(config: AppConfig, claims: MfaTicketClaims): Promise<string> {
  return new SignJWT({ ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(getJwtSecret(config))
}

export async function verifyMfaTicket(config: AppConfig, ticket: string): Promise<MfaTicketClaims> {
  const { payload } = await jwtVerify(ticket, getJwtSecret(config))

  if ((payload.type !== 'mfa' && payload.type !== 'mfa_enroll') || typeof payload.uid !== 'string' || typeof payload.username !== 'string') {
    throw new Error('Invalid MFA ticket payload.')
  }

  return {
    uid: payload.uid,
    username: payload.username,
    type: payload.type,
  }
}
