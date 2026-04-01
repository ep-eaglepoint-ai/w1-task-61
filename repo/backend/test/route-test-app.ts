import bodyParser from 'koa-bodyparser'
import Koa from 'koa'
import type Router from '@koa/router'

import { createError } from '../src/lib/http.js'
import { HttpError } from '../src/lib/http-error.js'

export function createRouteTestApp(router: Router) {
  const app = new Koa()

  app.use(async (ctx, next) => {
    ctx.state.correlationId = 'test-correlation-id'

    try {
      await next()
    } catch (error) {
      if (error instanceof HttpError) {
        ctx.status = error.status
        ctx.body = createError(ctx.state.correlationId, error.code, error.message, error.details, error.retriable)
        return
      }

      throw error
    }
  })

  app.use(bodyParser())
  app.use(router.routes())
  app.use(router.allowedMethods())

  return app
}
