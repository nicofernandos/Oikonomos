import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';
import type { PoolClient, QueryResultRow } from 'pg';

const { Pool, types } = pg;

types.setTypeParser(20, (value: string) => value);

// Menyimpan connection string khusus untuk alur request yang berjalan.
const databaseContext = new AsyncLocalStorage<string>();

export function withWorkerDatabase<T>(
  connectionString: string,
  callback: () => T,
): T {
  return databaseContext.run(connectionString, callback);
}

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private localPool?: InstanceType<typeof Pool>;

  constructor(private readonly config: ConfigService) {}

  private acquirePool() {
    const workerConnectionString = databaseContext.getStore();

    if (workerConnectionString !== undefined) {
      return {
        pool: new Pool({
          connectionString: workerConnectionString,
          max: 1,
        }),
        temporary: true,
      };
    }

    this.localPool ??= new Pool({
      connectionString:
        this.config.getOrThrow<string>('DATABASE_URL'),
    });

    return {
      pool: this.localPool,
      temporary: false,
    };
  }

  async query<T extends QueryResultRow>(
    text: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    const { pool, temporary } = this.acquirePool();

    try {
      const result = await pool.query<T>(text, params);
      return result.rows;
    } finally {
      if (temporary) {
        await pool.end();
      }
    }
  }

  async withTransaction<T>(
    fn: (client: PoolClient) => Promise<T>,
    actorId?: number,
  ): Promise<T> {
    if (
      actorId !== undefined &&
      (
        !Number.isSafeInteger(actorId) ||
        actorId < 1 ||
        actorId > 2147483647
      )
    ) {
      throw new RangeError('ID pelaku tidak valid');
    }

    const { pool, temporary } = this.acquirePool();

    try {
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        if (actorId !== undefined) {
          await client.query(
            "SELECT set_config('oikonomos.actor_id', $1, true)",
            [String(actorId)],
          );
        }

        const result = await fn(client);
        await client.query('COMMIT');

        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    } finally {
      if (temporary) {
        await pool.end();
      }
    }
  }

  async onModuleDestroy() {
    await this.localPool?.end();
  }
}