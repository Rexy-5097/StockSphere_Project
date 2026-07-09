import postgres from 'postgres';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

/**
 * Ensures all required environment and Docker services are running and accessible
 * prior to running integration tests. Throws an explicit diagnostic error if not.
 */
export async function ensureIntegrationPrerequisites(): Promise<void> {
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
    throw new Error(
      'PREREQUISITE FAILURE: DATABASE_URL environment variable is missing.\n' +
        'Please verify that a valid .env file exists in the project workspace.'
    );
  }

  try {
    const client = postgres(databaseUrl, {
      connect_timeout: 2,
      max: 1,
    });
    await client`SELECT 1`;
    await client.end();
  } catch (error) {
    throw new Error(
      'PREREQUISITE FAILURE: The integration test database is offline or unreachable.\n' +
        'Connection Details: ' +
        (error as Error).message +
        '\n\n' +
        '👉 Please spin up the PostgreSQL Docker container before running integration tests:\n' +
        '   pnpm db:up   (or: docker compose -f docker/docker-compose.yml up -d)\n'
    );
  }
}

export async function isIntegrationDbAvailable(): Promise<boolean> {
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
    return false;
  }

  try {
    const client = postgres(databaseUrl, {
      connect_timeout: 1,
      max: 1,
    });
    await client`SELECT 1`;
    await client.end();
    return true;
  } catch {
    return false;
  }
}
