import Router from '@koa/router'
import type { BootstrapPayload } from '@leaseops/shared'
import { moduleCatalog } from '@leaseops/shared'

import type { AppConfig } from '../config.js'
import { createSuccess } from '../lib/http.js'

export function createSystemRouter(config: AppConfig): Router {
  const router = new Router()

  router.get('/system/bootstrap', (ctx) => {
    const payload: BootstrapPayload = {
      app_name: config.appName,
      version: config.version,
      environment: config.environment,
      api_base_path: config.apiBasePath,
      docs: [],
      modules: moduleCatalog,
      runtime_policy: {
        env_files_allowed: false,
        development_configuration: 'direct_variables',
        frontend_ui_stack: ['tailwindcss', 'shadcn-style-components'],
        e2e_framework: 'playwright',
      },
    }

    ctx.body = createSuccess(payload, ctx.state.correlationId)
  })

  return router
}
