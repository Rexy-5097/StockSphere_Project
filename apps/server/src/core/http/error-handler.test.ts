import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import request from 'supertest';
import { globalErrorHandler } from './error-handler.js';
import { requestContextPlugin } from './middleware.js';
import {
  DatabaseConnectionException,
  DatabaseQueryException,
  RedisConnectionException,
  StorageException,
  TimeoutException,
  SerializationException,
  MigrationException,
  ExternalServiceException,
} from '../exceptions/index.js';

describe('Global Error Handler Integration Tests', () => {
  const buildTestApp = () => {
    const app = Fastify({ logger: false });
    app.setErrorHandler(globalErrorHandler);
    app.register(requestContextPlugin);

    app.get('/trigger/db-conn', async () => {
      throw new DatabaseConnectionException('Postgres unavailable.');
    });

    app.get('/trigger/db-query', async () => {
      throw new DatabaseQueryException('Invalid syntax.');
    });

    app.get('/trigger/redis-conn', async () => {
      throw new RedisConnectionException('Redis offline.');
    });

    app.get('/trigger/storage', async () => {
      throw new StorageException('MinIO disk write error.');
    });

    app.get('/trigger/timeout', async () => {
      throw new TimeoutException('Operation timed out.');
    });

    app.get('/trigger/serialization', async () => {
      throw new SerializationException('JSON parsing failed.');
    });

    app.get('/trigger/migration', async () => {
      throw new MigrationException('Migration schema mismatch.');
    });

    app.get('/trigger/external', async () => {
      throw new ExternalServiceException('AI server unreachable.');
    });

    return app;
  };

  it('should map DatabaseConnectionException to 503 and return database connection error payload', async () => {
    const app = buildTestApp();
    await app.ready();

    const res = await request(app.server).get('/trigger/db-conn').expect(503);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('DATABASE_CONNECTION_ERROR');
    expect(res.body.meta).toHaveProperty('requestId');
    await app.close();
  });

  it('should map DatabaseQueryException to 500 and return database query error payload', async () => {
    const app = buildTestApp();
    await app.ready();

    const res = await request(app.server).get('/trigger/db-query').expect(500);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('DATABASE_QUERY_ERROR');
    await app.close();
  });

  it('should map RedisConnectionException to 503 and return redis connection error payload', async () => {
    const app = buildTestApp();
    await app.ready();

    const res = await request(app.server).get('/trigger/redis-conn').expect(503);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('REDIS_CONNECTION_ERROR');
    await app.close();
  });

  it('should map StorageException to 503 and return storage error payload', async () => {
    const app = buildTestApp();
    await app.ready();

    const res = await request(app.server).get('/trigger/storage').expect(503);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('STORAGE_ERROR');
    await app.close();
  });

  it('should map TimeoutException to 504 and return timeout error payload', async () => {
    const app = buildTestApp();
    await app.ready();

    const res = await request(app.server).get('/trigger/timeout').expect(504);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('TIMEOUT_ERROR');
    await app.close();
  });

  it('should map SerializationException to 500 and return serialization error payload', async () => {
    const app = buildTestApp();
    await app.ready();

    const res = await request(app.server).get('/trigger/serialization').expect(500);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('SERIALIZATION_ERROR');
    await app.close();
  });

  it('should map MigrationException to 500 and return migration error payload', async () => {
    const app = buildTestApp();
    await app.ready();

    const res = await request(app.server).get('/trigger/migration').expect(500);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('MIGRATION_ERROR');
    await app.close();
  });

  it('should map ExternalServiceException to 500 and return external service error payload', async () => {
    const app = buildTestApp();
    await app.ready();

    const res = await request(app.server).get('/trigger/external').expect(500);

    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('EXTERNAL_SERVICE_ERROR');
    await app.close();
  });
});
