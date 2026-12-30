import pg from 'pg';

/** An error whose message is safe to show to the person using the site. */
export class Oops extends Error {
  constructor(public status: number, message: string) { super(message); }
}

let pool: pg.Pool | undefined;
function open() {
  if (!process.env.DATABASE_URL) throw new Oops(503, 'The database is not connected yet.');
  if (!pool) {
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 15_000 });
    // A sleeping database closes idle connections. Without this, that would crash the server.
    pool.on('error', (e) => console.error('idle connection closed:', e.message));
  }
  return pool;
}

export type Row = Record<string, any>;
export const rows = async (sql: string, args: unknown[] = []): Promise<Row[]> => (await open().query(sql, args)).rows;
export const one = async (sql: string, args: unknown[] = []): Promise<Row | undefined> => (await rows(sql, args))[0];

export async function transaction<T>(work: (query: (sql: string, args?: unknown[]) => Promise<Row[]>) => Promise<T>): Promise<T> {
  const client = await open().connect();
  try {
    await client.query('BEGIN');
    const result = await work(async (sql, args = []) => (await client.query(sql, args)).rows);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Counts one use, and refuses when there have been too many. */
export async function limit(key: string, most: number, period: string, message: string) {
  const { used } = (await one(
    `INSERT INTO limits (key, used, resets_at) VALUES ($1, 1, now() + $2::interval)
     ON CONFLICT (key) DO UPDATE SET
       used = CASE WHEN limits.resets_at < now() THEN 1 ELSE limits.used + 1 END,
       resets_at = CASE WHEN limits.resets_at < now() THEN now() + $2::interval ELSE limits.resets_at END
     RETURNING used`, [key, period]))!;
  if (used > most) throw new Oops(429, message);
}
