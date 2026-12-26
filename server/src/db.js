import { mkdirSync, readFileSync } from 'node:fs';
import { config } from './config.js';

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

/**
 * Opens a database and returns the same small interface for both engines:
 *   query(sql, params) -> rows
 *   one(sql, params)   -> first row or null
 *   tx(fn)             -> runs fn inside a transaction
 *
 * With a URL it uses a normal PostgreSQL server. Without one it uses PGlite,
 * which is PostgreSQL compiled to run inside Node, so nothing needs installing.
 */
export async function openDatabase({ url = config.databaseUrl, dataDir = config.dataDir } = {}) {
  const db = url ? await openPostgres(url) : await openPglite(dataDir);
  await db.exec(schema);
  return db;
}

const wrap = (run) => ({
  query: run,
  one: async (sql, params) => (await run(sql, params))[0] ?? null,
});

async function openPostgres(url) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url });
  return {
    ...wrap(async (sql, params) => (await pool.query(sql, params)).rows),
    exec: (sql) => pool.query(sql),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(wrap(async (sql, params) => (await client.query(sql, params)).rows));
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

async function openPglite(dataDir) {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dataDir && !dataDir.startsWith('memory://')) mkdirSync(dataDir, { recursive: true });
  const lite = await PGlite.create(dataDir || 'memory://');
  return {
    ...wrap(async (sql, params) => (await lite.query(sql, params)).rows),
    exec: (sql) => lite.exec(sql),
    tx: (fn) => lite.transaction((t) => fn(wrap(async (sql, params) => (await t.query(sql, params)).rows))),
    close: () => lite.close(),
  };
}
