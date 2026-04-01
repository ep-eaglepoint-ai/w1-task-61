import { mkdtemp, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { listMigrationFiles } from '../src/db/migration-runner.js'

describe('migration runner', () => {
  it('sorts sql files lexicographically and ignores non-sql files', async () => {
    const tempDir = await mkdtemp(path.join(os.tmpdir(), 'leaseops-migrations-'))

    await writeFile(path.join(tempDir, '002_second.sql'), 'SELECT 1;')
    await writeFile(path.join(tempDir, '001_first.sql'), 'SELECT 1;')
    await writeFile(path.join(tempDir, 'notes.txt'), 'ignore')

    const files = await listMigrationFiles(tempDir)

    expect(files).toEqual(['001_first.sql', '002_second.sql'])
  })
})
