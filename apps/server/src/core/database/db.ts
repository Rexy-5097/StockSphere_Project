import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as dotenv from 'dotenv';

import * as path from 'path';
import * as fs from 'fs';

// Load environmental variables dynamically by searching common directories
const searchPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../.env'),
  path.resolve(process.cwd(), '../.env'),
  path.resolve(process.cwd(), 'apps/server/.env'),
];

for (const p of searchPaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p });
    break;
  }
}

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_URL environment variable is missing from the configuration context.');
}

// Initialize postgres client pool with query timeout and idle checks
export const pgClient = postgres(databaseUrl, {
  max: 10, // Max pool size optimized for MacBook Air M4
  idle_timeout: 30, // Idle connection timeout in seconds
  connect_timeout: 10, // Connect timeout in seconds
});

// Configure Drizzle DB client
export const db = drizzle(pgClient, {
  logger: process.env.NODE_ENV === 'development',
});
