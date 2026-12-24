import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { validateEnv } from './env.config.js';

describe('Environment Configuration Validation Tests', () => {
  const envBackup = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...envBackup };
  });

  afterEach(() => {
    process.env = { ...envBackup };
  });

  it('should validate valid environment configuration successfully', () => {
    process.env.NODE_ENV = 'development';
    process.env.PORT = '4000';
    process.env.DATABASE_URL = 'postgres://postgres:postgres_password@localhost:5432/stocksphere';
    process.env.JWT_ACCESS_SECRET = 'short';
    process.env.JWT_REFRESH_SECRET = 'short';

    const config = validateEnv(true);
    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(4000);
    expect(config.DATABASE_URL).toBe(process.env.DATABASE_URL);
  });

  it('should fail validation if DATABASE_URL is not a valid URL', () => {
    process.env.DATABASE_URL = 'not_a_url';
    expect(() => validateEnv(true)).toThrow();
  });

  it('should enforce production security checks when NODE_ENV is production', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgres://postgres:postgres_password@localhost:5432/stocksphere';

    // Unsafe default key
    process.env.JWT_ACCESS_SECRET = 'your_super_secret_access_token_key_change_me_in_production';
    process.env.JWT_REFRESH_SECRET = 'your_super_secret_refresh_token_key_change_me_in_production';
    expect(() => validateEnv(true)).toThrow('PRODUCTION HARDENING FAILURE');

    // Safe length key
    process.env.EXPOSE_AUTH_TOKENS = 'false';
    process.env.JWT_ACCESS_SECRET = 'a_very_long_secure_string_at_least_32_chars_long';
    process.env.JWT_REFRESH_SECRET = 'another_very_long_secure_string_at_least_32_chars_long';
    const config = validateEnv(true);
    expect(config.NODE_ENV).toBe('production');
  });

  it('should refuse to expose account tokens in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgres://postgres:postgres_password@localhost:5432/stocksphere';
    process.env.JWT_ACCESS_SECRET = 'a_very_long_secure_string_at_least_32_chars_long';
    process.env.JWT_REFRESH_SECRET = 'another_very_long_secure_string_at_least_32_chars_long';
    process.env.EXPOSE_AUTH_TOKENS = 'true';
    expect(() => validateEnv(true)).toThrow('EXPOSE_AUTH_TOKENS');
  });

  it('should reject short secrets in production mode', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgres://postgres:postgres_password@localhost:5432/stocksphere';

    process.env.JWT_ACCESS_SECRET = 'too-short';
    process.env.JWT_REFRESH_SECRET = 'another_very_long_secure_string_at_least_32_chars_long';
    expect(() => validateEnv(true)).toThrow('PRODUCTION HARDENING FAILURE');
  });
});
