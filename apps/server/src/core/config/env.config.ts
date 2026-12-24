import { z } from 'zod';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

// Load environment variables before validation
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

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().url().min(1, 'DATABASE_URL is required'),
  TIMESCALEDB_URL: z.string().url().optional(),

  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_URL: z.string().url().default('redis://localhost:6379/0'),

  MINIO_ENDPOINT: z.string().default('localhost'),
  MINIO_PORT: z.coerce.number().int().positive().default(9000),
  MINIO_USE_SSL: z.coerce.boolean().default(false),

  JWT_ACCESS_SECRET: z.string().min(1, 'JWT_ACCESS_SECRET is required'),
  JWT_REFRESH_SECRET: z.string().min(1, 'JWT_REFRESH_SECRET is required'),

  // Requests allowed per IP address per minute.
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),

  // Returns email verification / password reset tokens in API responses, because no real
  // email provider is wired up yet. Local development and tests only.
  EXPOSE_AUTH_TOKENS: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),

  AI_SERVICE_URL: z.string().url().default('http://localhost:8000'),
});

export type EnvConfig = z.infer<typeof envSchema>;

let parsedEnv: EnvConfig;

export function validateEnv(force = false): EnvConfig {
  if (parsedEnv && !force) return parsedEnv;

  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error('❌ Environment configuration validation failed:');
    console.error(JSON.stringify(result.error.format(), null, 2));
    throw new Error('Invalid environment configuration');
  }

  const config = result.data;

  // Hardening: Enforce production security policies
  if (config.NODE_ENV === 'production') {
    if (config.EXPOSE_AUTH_TOKENS) {
      throw new Error(
        'PRODUCTION HARDENING FAILURE: EXPOSE_AUTH_TOKENS must not be enabled in production.'
      );
    }

    const unsafeDefaults = [
      'your_super_secret_access_token_key_change_me_in_production',
      'your_super_secret_refresh_token_key_change_me_in_production',
      'super-secret-key-change-in-production',
    ];

    if (unsafeDefaults.includes(config.JWT_ACCESS_SECRET) || config.JWT_ACCESS_SECRET.length < 32) {
      throw new Error(
        'PRODUCTION HARDENING FAILURE: JWT_ACCESS_SECRET must be at least 32 characters long ' +
          'and cannot be an insecure default value.'
      );
    }

    if (
      unsafeDefaults.includes(config.JWT_REFRESH_SECRET) ||
      config.JWT_REFRESH_SECRET.length < 32
    ) {
      throw new Error(
        'PRODUCTION HARDENING FAILURE: JWT_REFRESH_SECRET must be at least 32 characters long ' +
          'and cannot be an insecure default value.'
      );
    }
  }

  parsedEnv = config;
  return config;
}

export const envConfig = validateEnv();
