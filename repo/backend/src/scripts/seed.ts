import { loadConfig } from '../config.js'
import { createDatabaseClient } from '../db/client.js'
import { runMigrations } from '../db/migration-runner.js'
import { runSeeds } from '../db/seed-runner.js'
import { logger } from '../lib/logger.js'
import { seedBootstrapAdmin } from '../modules/auth/service.js'

async function main() {
  const config = loadConfig()
  const database = createDatabaseClient(config.database)

  try {
    await runMigrations(database)
    const result = await runSeeds(database)
    await seedBootstrapAdmin({ config, database })
    logger.info('Database seeds applied.', {
      action: 'database.seed',
      applied_count: result.applied.length,
      applied_files: result.applied,
      outcome: 'completed',
    })
  } finally {
    await database.close()
  }
}

await main()
