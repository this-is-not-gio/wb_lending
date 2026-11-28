import { config } from 'dotenv';
import { existsSync } from 'fs';
import { dirname, join } from 'path';

// Load the nearest .env walking up from here (repo root; each worktree has its own).
for (let dir = __dirname; ; dir = dirname(dir)) {
  if (existsSync(join(dir, '.env'))) {
    config({ path: join(dir, '.env') });
    break;
  }
  if (dirname(dir) === dir) break;
}

export function databaseUrl(): string {
  const key = process.env.NODE_ENV === 'test' ? 'DATABASE_URL_TEST' : 'DATABASE_URL';
  const url = process.env[key];
  if (!url) throw new Error(`${key} is not set`);
  return url;
}
