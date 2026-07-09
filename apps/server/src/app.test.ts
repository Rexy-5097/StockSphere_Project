import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from './app.js';
import { FastifyInstance } from 'fastify';

describe('Fastify Server Core Endpoints', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    process.env.BYPASS_HEALTH_CHECKS = 'true';
    app = buildApp();
    await app.ready();
  });

  afterAll(async () => {
    delete process.env.BYPASS_HEALTH_CHECKS;
    await app.close();
  });

  it('should return 200 and healthy on /health endpoint', async () => {
    const res = await request(app.server).get('/health').expect(200);

    expect(res.body).toHaveProperty('status');
    expect(res.body.status).toBe('healthy');
    expect(res.body).toHaveProperty('timestamp');
  });

  it('should return 200 and ready status on /ready endpoint', async () => {
    const res = await request(app.server).get('/ready').expect(200);

    expect(res.body).toHaveProperty('status');
    expect(res.body.status).toBe('ready');
    expect(res.body).toHaveProperty('services');
  });

  it('should route module healthchecks explicitly', async () => {
    const res = await request(app.server).get('/api/v1/iam/health').expect(200);

    expect(res.body).toEqual({ module: 'iam', status: 'active' });
  });
});
