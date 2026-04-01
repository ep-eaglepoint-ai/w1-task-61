import { loadConfig } from './config.js'
import { createApp } from './app.js'
import { logger } from './lib/logger.js'

const config = loadConfig()
const app = createApp(config)

app.listen(config.port, () => {
  logger.info('LeaseOps backend listening.', {
    action: 'server.start',
    port: config.port,
    environment: config.environment,
    outcome: 'started',
  })
})
