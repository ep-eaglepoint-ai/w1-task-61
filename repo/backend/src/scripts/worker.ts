import { loadConfig } from '../config.js'
import { createDatabaseClient } from '../db/client.js'
import { logger } from '../lib/logger.js'
import { seedBootstrapAdmin } from '../modules/auth/service.js'
import { runDueScheduledJobs } from '../modules/jobs/service.js'

const config = loadConfig()
const database = createDatabaseClient(config.database)

await seedBootstrapAdmin({ config, database })

async function tick() {
  await runDueScheduledJobs({ config, database })
}

logger.info('Worker scheduler starting.', {
  action: 'worker.start',
  poll_interval_ms: config.scheduler.pollIntervalMs,
  timezone: config.scheduler.businessTimezone,
  outcome: 'started',
})

await tick()
setInterval(() => {
  void tick()
}, config.scheduler.pollIntervalMs)
