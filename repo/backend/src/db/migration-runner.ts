import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import type { DatabaseClient } from './client.js'

const MIGRATIONS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  filename VARCHAR(255) NOT NULL UNIQUE,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
)
`

export function getMigrationsDirectory(): string {
  const candidates = [
    path.resolve(process.cwd(), 'migrations'),
    path.resolve(process.cwd(), 'backend/migrations'),
  ]

  const resolved = candidates.find((candidate) => existsSync(candidate))

  if (!resolved) {
    throw new Error('Unable to resolve the migrations directory.')
  }

  return resolved
}

export async function listMigrationFiles(directory = getMigrationsDirectory()): Promise<string[]> {
  const files = await readdir(directory)

  return files
    .filter((file) => file.endsWith('.sql'))
    .sort((left, right) => left.localeCompare(right))
}

export async function ensureMigrationsTable(database: DatabaseClient): Promise<void> {
  await database.execute(MIGRATIONS_TABLE_SQL)
}

export async function runMigrations(database: DatabaseClient): Promise<{ applied: string[] }> {
  await ensureMigrationsTable(database)

  const existing = await database.query<{ filename: string }>('SELECT filename FROM schema_migrations ORDER BY filename ASC')
  const appliedFiles = new Set(existing.map((row) => row.filename))
  const files = await listMigrationFiles()
  const newlyApplied: string[] = []

  for (const file of files) {
    if (appliedFiles.has(file)) {
      continue
    }

    const sql = await readFile(path.join(getMigrationsDirectory(), file), 'utf8')

    await database.execute(sql)
    await database.execute('INSERT INTO schema_migrations (filename) VALUES (?)', [file])
    newlyApplied.push(file)
  }

  return { applied: newlyApplied }
}
