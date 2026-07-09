import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../../../app.js';
import { isIntegrationDbAvailable } from '../../../../core/database/test-prerequisites.js';

const hasDb = await isIntegrationDbAvailable();

describe.runIf(hasDb)('Files HTTP Integration Tests', () => {
  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/files/health returns active', async () => {
    const res = await request(app.server).get('/api/v1/files/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('active');
    expect(res.body.module).toBe('files');
  });
});

describe.skipIf(hasDb)('Files Integration Tests (DB offline)', () => {
  it('skips all integration tests when database is unavailable', () => {
    expect(true).toBe(true);
  });
});
