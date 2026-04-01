function requireEnv(name: string): string {
  const value = process.env[name]

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`)
  }

  return value
}

export interface AppConfig {
  appName: string
  environment: string
  port: number
  version: string
  apiBasePath: string
  database: {
    host: string
    port: number
    user: string
    password: string
    name: string
    connectionLimit: number
  }
  auth: {
    jwtSecret: string
    accessTokenTtlMinutes: number
    refreshTokenTtlDays: number
    idleTimeoutMinutes: number
    lockoutThreshold: number
    lockoutWindowMinutes: number
    csrfCookieName: string
    refreshCookieName: string
    totpIssuer: string
    requestSignatureWindowMs: number
  }
  bootstrapAdmin: {
    username: string
    password: string
    displayName: string
    email: string
  }
  privacy: {
    fieldEncryptionKey: string
  }
  scheduler: {
    businessTimezone: string
    pollIntervalMs: number
  }
}

export function loadConfig(): AppConfig {
  return {
    appName: requireEnv('APP_NAME'),
    environment: requireEnv('NODE_ENV'),
    port: Number(requireEnv('PORT')),
    version: requireEnv('APP_VERSION'),
    apiBasePath: '/api/v1',
    database: {
      host: requireEnv('DB_HOST'),
      port: Number(requireEnv('DB_PORT')),
      user: requireEnv('DB_USER'),
      password: requireEnv('DB_PASSWORD'),
      name: requireEnv('DB_NAME'),
      connectionLimit: Number(process.env.DB_CONNECTION_LIMIT ?? 10),
    },
    auth: {
      jwtSecret: requireEnv('APP_JWT_SECRET'),
      accessTokenTtlMinutes: Number(process.env.ACCESS_TOKEN_TTL_MINUTES ?? 30),
      refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 7),
      idleTimeoutMinutes: Number(process.env.IDLE_TIMEOUT_MINUTES ?? 30),
      lockoutThreshold: Number(process.env.LOCKOUT_THRESHOLD ?? 5),
      lockoutWindowMinutes: Number(process.env.LOCKOUT_WINDOW_MINUTES ?? 15),
      csrfCookieName: process.env.CSRF_COOKIE_NAME ?? 'leaseops_csrf_token',
      refreshCookieName: process.env.REFRESH_COOKIE_NAME ?? 'leaseops_refresh_token',
      totpIssuer: requireEnv('TOTP_ISSUER'),
      requestSignatureWindowMs: Number(process.env.REQUEST_SIGNATURE_WINDOW_MS ?? 300000),
    },
    bootstrapAdmin: {
      username: requireEnv('BOOTSTRAP_ADMIN_USERNAME'),
      password: requireEnv('BOOTSTRAP_ADMIN_PASSWORD'),
      displayName: requireEnv('BOOTSTRAP_ADMIN_DISPLAY_NAME'),
      email: requireEnv('BOOTSTRAP_ADMIN_EMAIL'),
    },
    privacy: {
      fieldEncryptionKey: requireEnv('FIELD_ENCRYPTION_KEY'),
    },
    scheduler: {
      businessTimezone: process.env.BUSINESS_TIMEZONE ?? 'UTC',
      pollIntervalMs: Number(process.env.SCHEDULER_POLL_INTERVAL_MS ?? 60000),
    },
  }
}
