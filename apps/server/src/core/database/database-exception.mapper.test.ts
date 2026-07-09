import { describe, it, expect } from 'vitest';
import { mapDatabaseException } from './database-exception.mapper.js';
import { DatabaseConnectionException, DatabaseQueryException } from '../exceptions/index.js';

describe('Database Exception Mapper Tests', () => {
  it('should map ECONNREFUSED network error to DatabaseConnectionException', () => {
    const networkError = new Error('connect ECONNREFUSED 127.0.0.1:5432');
    (networkError as unknown as Record<string, unknown>).code = 'ECONNREFUSED';

    expect(() => mapDatabaseException(networkError)).toThrow(DatabaseConnectionException);
    expect(() => mapDatabaseException(networkError)).toThrow(/connection failed/);
  });

  it('should map ETIMEDOUT network error to DatabaseConnectionException', () => {
    const networkError = new Error('connect ETIMEDOUT');
    (networkError as unknown as Record<string, unknown>).code = 'ETIMEDOUT';

    expect(() => mapDatabaseException(networkError)).toThrow(DatabaseConnectionException);
  });

  it('should map Postgres connection-class codes to DatabaseConnectionException', () => {
    const pgError = new Error('admin shutdown');
    (pgError as unknown as Record<string, unknown>).name = 'PostgresError';
    (pgError as unknown as Record<string, unknown>).code = '57P01'; // Class 57 Operator Intervention

    expect(() => mapDatabaseException(pgError)).toThrow(DatabaseConnectionException);
    expect(() => mapDatabaseException(pgError)).toThrow(/connection error \(57P01\)/);
  });

  it('should map generic query errors to DatabaseQueryException', () => {
    const pgError = new Error('relation "non_existent_table" does not exist');
    (pgError as unknown as Record<string, unknown>).name = 'PostgresError';
    (pgError as unknown as Record<string, unknown>).code = '42P01'; // Class 42 Syntax Error or Access Rule Violation

    expect(() => mapDatabaseException(pgError)).toThrow(DatabaseQueryException);
    expect(() => mapDatabaseException(pgError)).toThrow(/query failed/);
  });

  it('should fallback to DatabaseQueryException for generic unknown errors', () => {
    const genericError = new Error('Some random db error');

    expect(() => mapDatabaseException(genericError)).toThrow(DatabaseQueryException);
  });
});
