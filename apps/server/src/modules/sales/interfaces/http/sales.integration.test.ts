import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../../../app.js';
import { isIntegrationDbAvailable } from '../../../../core/database/test-prerequisites.js';

const hasDb = await isIntegrationDbAvailable();

describe.runIf(hasDb)('Sales HTTP API Integration Tests', () => {
  const app = buildApp();

  beforeAll(async () => {
    await app.ready();
  });

  describe('Customer Accounts & Sales Orders endpoints', () => {
    it('should query customers list', async () => {
      const res = await request(app.server).get('/api/v1/customers').expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.customers).toBeInstanceOf(Array);
    });

    it('should query sales orders list', async () => {
      const res = await request(app.server).get('/api/v1/orders').expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.orders).toBeInstanceOf(Array);
    });
  });
});
