import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../../../app.js';
import { isIntegrationDbAvailable } from '../../../../core/database/test-prerequisites.js';

const hasDb = await isIntegrationDbAvailable();

describe.runIf(hasDb)('Procurement Module HTTP API Integration Tests', () => {
  const app = buildApp();

  beforeAll(async () => {
    await app.ready();
  });

  describe('Supplier Flow', () => {
    const supplierCode = `SUP-${Math.floor(100000 + Math.random() * 900000)}`;

    it('should create and retrieve a supplier successfully', async () => {
      const createRes = await request(app.server)
        .post('/api/v1/suppliers')
        .send({
          supplierCode,
          legalName: 'Integration Supplier LLC',
          email: 'integration@supplier.com',
          status: 'ACTIVE',
        })
        .expect(201);

      expect(createRes.body.success).toBe(true);
      expect(createRes.body.data).toHaveProperty('legalName', 'Integration Supplier LLC');

      const savedId = createRes.body.data.id;

      const getRes = await request(app.server).get(`/api/v1/suppliers/${savedId}`).expect(200);

      expect(getRes.body.success).toBe(true);
      expect(getRes.body.data).toHaveProperty('supplierCode', supplierCode);
    });
  });
});
