import type Koa from 'koa'

export function getCorrelationId(ctx: Koa.Context): string {
  const incoming = ctx.get('X-Correlation-Id').trim()

  if (incoming) {
    return incoming
  }

  return `req_${crypto.randomUUID()}`
}
