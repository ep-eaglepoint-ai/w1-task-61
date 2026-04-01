import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import type { DatabaseClient } from './client.js'

const SEED_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS seed_runs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  filename VARCHAR(255) NOT NULL UNIQUE,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
)
`

export function getSeedsDirectory(): string {
  const candidates = [
    path.resolve(process.cwd(), 'seeds'),
    path.resolve(process.cwd(), 'backend/seeds'),
  ]

  const resolved = candidates.find((candidate) => existsSync(candidate))

  if (!resolved) {
    throw new Error('Unable to resolve the seeds directory.')
  }

  return resolved
}

export async function listSeedFiles(directory = getSeedsDirectory()): Promise<string[]> {
  const files = await readdir(directory)

  return files
    .filter((file) => file.endsWith('.sql'))
    .sort((left, right) => left.localeCompare(right))
}

export async function ensureSeedsTable(database: DatabaseClient): Promise<void> {
  await database.execute(SEED_TABLE_SQL)
}

export async function runSeeds(database: DatabaseClient): Promise<{ applied: string[] }> {
  await ensureSeedsTable(database)

  const existing = await database.query<{ filename: string }>('SELECT filename FROM seed_runs ORDER BY filename ASC')
  const appliedFiles = new Set(existing.map((row) => row.filename))
  const files = await listSeedFiles()
  const newlyApplied: string[] = []

  for (const file of files) {
    if (appliedFiles.has(file)) {
      continue
    }

    const sql = await readFile(path.join(getSeedsDirectory(), file), 'utf8')
    await database.execute(sql)
    await database.execute('INSERT INTO seed_runs (filename) VALUES (?)', [file])
    newlyApplied.push(file)
  }

  return { applied: newlyApplied }
}
