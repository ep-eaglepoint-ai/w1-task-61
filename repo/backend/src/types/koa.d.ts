import 'koa'

declare module 'koa' {
  interface LeaseOpsAuthState {
    userId: string
    username: string
    displayName: string
    roles: string[]
    permissions: string[]
    sessionId: string
    accessToken: string
    csrfTokenHash: string
  }

  interface DefaultState {
    correlationId: string
    auth?: LeaseOpsAuthState
  }
}
