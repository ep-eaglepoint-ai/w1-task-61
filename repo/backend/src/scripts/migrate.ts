import { loadConfig } from '../config.js'
import { createDatabaseClient } from '../db/client.js'
import { runMigrations } from '../db/migration-runner.js'
import { logger } from '../lib/logger.js'

async function main() {
  const config = loadConfig()
  const database = createDatabaseClient(config.database)

  try {
    const result = await runMigrations(database)
    logger.info('Database migrations applied.', {
      action: 'database.migrate',
      applied_count: result.applied.length,
      applied_files: result.applied,
      outcome: 'completed',
    })
  } finally {
    await database.close()
  }
}

await main()
