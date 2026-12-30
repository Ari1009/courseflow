import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.warn('DATABASE_URL is not set, so the tables were not created. Sign in will not work until it is.');
  process.exit(0);
}
const db = new pg.Client({ connectionString: url });
await db.connect();
// Two builds at once must not create the same table together.
await db.query('SELECT pg_advisory_lock(4418)');
await db.query(readFileSync(new URL('../server/schema.sql', import.meta.url), 'utf8'));
await db.query("DELETE FROM sessions WHERE expires_at < now()");
await db.query("DELETE FROM limits WHERE resets_at < now()");
await db.end();
console.log('Database is ready.');
