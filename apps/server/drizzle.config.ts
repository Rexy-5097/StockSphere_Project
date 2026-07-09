import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

// Load env variables
dotenv.config({ path: '../../.env' });

export default defineConfig({
  schema: './dist/core/database/schema.js',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ||
      'postgres://postgres:postgres_password@localhost:5432/stocksphere',
  },
  verbose: true,
  strict: true,
});
