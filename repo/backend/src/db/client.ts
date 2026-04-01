import mysql, { type RowDataPacket } from 'mysql2/promise'

import type { AppConfig } from '../config.js'

export interface DatabaseHealth {
  database: 'up' | 'down'
  migrationsApplied: number
}

export interface DatabaseExecutor {
  query<T>(sql: string, values?: unknown[]): Promise<T[]>
  execute(sql: string, values?: unknown[]): Promise<void>
}

export interface DatabaseClient extends DatabaseExecutor {
  ping(): Promise<DatabaseHealth>
  transaction<T>(handler: (executor: DatabaseExecutor) => Promise<T>): Promise<T>
  close(): Promise<void>
}

class MysqlDatabaseClient implements DatabaseClient {
  private readonly pool: mysql.Pool

  constructor(config: AppConfig['database']) {
    this.pool = mysql.createPool({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
      database: config.name,
      connectionLimit: config.connectionLimit,
      multipleStatements: true,
      namedPlaceholders: false,
    })
  }

  async query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
    const [rows] = await this.pool.query(sql, values as never[])
    return rows as T[]
  }

  async execute(sql: string, values: unknown[] = []): Promise<void> {
    await this.pool.query(sql, values as never[])
  }

  async transaction<T>(handler: (executor: DatabaseExecutor) => Promise<T>): Promise<T> {
    const connection = await this.pool.getConnection()

    const executor: DatabaseExecutor = {
      query: async <TResult>(sql: string, values: unknown[] = []) => {
        const [rows] = await connection.query(sql, values as never[])
        return rows as TResult[]
      },
      execute: async (sql: string, values: unknown[] = []) => {
        await connection.query(sql, values as never[])
      },
    }

    try {
      await connection.beginTransaction()
      const result = await handler(executor)
      await connection.commit()
      return result
    } catch (error) {
      await connection.rollback()
      throw error
    } finally {
      connection.release()
    }
  }

  async ping(): Promise<DatabaseHealth> {
    try {
      await this.pool.query('SELECT 1')

      const [result] = await this.pool.query<(RowDataPacket & { count: number })[]>(
        'SELECT COUNT(*) AS count FROM schema_migrations',
      )

      return {
        database: 'up',
        migrationsApplied: result[0]?.count ?? 0,
      }
    } catch {
      return {
        database: 'down',
        migrationsApplied: 0,
      }
    }
  }

  async close(): Promise<void> {
    await this.pool.end()
  }
}

export function createDatabaseClient(config: AppConfig['database']): DatabaseClient {
  return new MysqlDatabaseClient(config)
}
