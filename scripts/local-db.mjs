// Fallback when Docker is unavailable: runs a real Postgres 16 from npm on port 5432
// with the same user/password/databases as docker-compose.yml. Data in .pgdata/.
// Usage: pnpm db:local   (Ctrl+C to stop)
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';

const databaseDir = new URL('../.pgdata', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const fresh = !existsSync(databaseDir);
const pg = new EmbeddedPostgres({ databaseDir, user: 'wb', password: 'wb', port: 5432, persistent: true });

if (fresh) await pg.initialise();
await pg.start();
for (const db of ['wb_lending', 'wb_test']) {
  try {
    await pg.createDatabase(db);
  } catch {
    /* already exists */
  }
}
console.log('Postgres 16 running on localhost:5432 (user wb / wb). Ctrl+C to stop.');
const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
