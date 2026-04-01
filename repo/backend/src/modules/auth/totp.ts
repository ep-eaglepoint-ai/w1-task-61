import * as OTPAuth from 'otpauth'

import type { AppConfig } from '../../config.js'

export function createTotp(config: AppConfig, secret: string, username: string): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: config.auth.totpIssuer,
    label: username,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret,
  })
}

export function createTotpSecret(): string {
  return new OTPAuth.Secret({ size: 20 }).base32
}

export function createProvisioningUri(config: AppConfig, secret: string, username: string): string {
  return createTotp(config, secret, username).toString()
}

export function verifyTotpCode(config: AppConfig, secret: string, username: string, code: string): boolean {
  const totp = createTotp(config, secret, username)
  return totp.validate({ token: code, window: 1 }) !== null
}
