import { beforeEach, describe, expect, it, vi } from 'vitest'

const poolMocks = vi.hoisted(() => ({
  beginTransaction: vi.fn(),
  commit: vi.fn(),
  end: vi.fn(),
  getConnection: vi.fn(),
  poolQuery: vi.fn(),
  release: vi.fn(),
  rollback: vi.fn(),
  txQuery: vi.fn(),
}))

vi.mock('mysql2/promise', () => ({
  default: {
    createPool: vi.fn(() => ({
      query: poolMocks.poolQuery,
      getConnection: poolMocks.getConnection,
      end: poolMocks.end,
    })),
  },
}))

import { createDatabaseClient } from '../src/db/client.js'

describe('database client transactions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    poolMocks.getConnection.mockResolvedValue({
      beginTransaction: poolMocks.beginTransaction,
      commit: poolMocks.commit,
      query: poolMocks.txQuery,
      release: poolMocks.release,
      rollback: poolMocks.rollback,
    })
  })

  it('commits successful transactions and releases the connection', async () => {
    const client = createDatabaseClient({
      host: '127.0.0.1',
      port: 3306,
      user: 'leaseops',
      password: 'leaseops',
      name: 'leaseops',
      connectionLimit: 2,
    })

    poolMocks.txQuery.mockResolvedValueOnce([[{ id: 1 }]])

    const result = await client.transaction(async (tx) => tx.query<{ id: number }>('SELECT 1'))

    expect(result).toEqual([{ id: 1 }])
    expect(poolMocks.beginTransaction).toHaveBeenCalledOnce()
    expect(poolMocks.commit).toHaveBeenCalledOnce()
    expect(poolMocks.rollback).not.toHaveBeenCalled()
    expect(poolMocks.release).toHaveBeenCalledOnce()
  })

  it('rolls back and rethrows when work inside a transaction fails', async () => {
    const client = createDatabaseClient({
      host: '127.0.0.1',
      port: 3306,
      user: 'leaseops',
      password: 'leaseops',
      name: 'leaseops',
      connectionLimit: 2,
    })
    const failure = new Error('simulated downstream failure')

    await expect(client.transaction(async (tx) => {
      await tx.execute('INSERT INTO demo VALUES (?)', [1])
      throw failure
    })).rejects.toBe(failure)

    expect(poolMocks.beginTransaction).toHaveBeenCalledOnce()
    expect(poolMocks.commit).not.toHaveBeenCalled()
    expect(poolMocks.rollback).toHaveBeenCalledOnce()
    expect(poolMocks.release).toHaveBeenCalledOnce()
  })
})
