import { DatabaseConnectionException, DatabaseQueryException } from '../exceptions/index.js';

/**
 * Maps database/network driver-specific exceptions (e.g. from postgres-js or drizzle-orm)
 * to typed infrastructure-specific exceptions.
 * Prevents any driver leaks beyond the repository boundary.
 */
export function mapDatabaseException(error: unknown): never {
  const err = error as Record<string, unknown> | null | undefined;
  const message = (error as Error)?.message || '';
  const code = typeof err?.code === 'string' ? err.code : '';

  // 1. Detect TCP / network connection failures
  if (
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'ETIMEDOUT' ||
    message.includes('ECONNREFUSED') ||
    message.includes('connection') ||
    message.includes('connect')
  ) {
    throw new DatabaseConnectionException(`Database connection failed: ${message}`, error as Error);
  }

  // 2. Detect Postgres-specific driver errors (e.g. admin shutdown, system startup)
  if (err?.name === 'PostgresError') {
    // Class 57: Operator Intervention (admin shutdown, crash shutdown, etc)
    // Class 08: Connection Exception
    if (code.startsWith('57') || code.startsWith('08')) {
      throw new DatabaseConnectionException(
        `Database connection error (${code}): ${message}`,
        error as Error
      );
    }
  }

  // 3. General query errors
  throw new DatabaseQueryException(`Database query failed: ${message}`, error as Error);
}
