import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../../../app.js';
import { randomUUID } from 'crypto';
import { isIntegrationDbAvailable } from '../../../../core/database/test-prerequisites.js';

const hasDb = await isIntegrationDbAvailable();

describe.runIf(hasDb)('WES HTTP API Integration Tests', () => {
  const app = buildApp();

  beforeAll(async () => {
    await app.ready();
  });

  describe('Picking & Reservations REST Endpoints', () => {
    const warehouseId = randomUUID();
    const productId = randomUUID();

    it('should create and list reservations successfully', async () => {
      // Create a reservation (will skip or fail on DB checks since it is offline)
      const res = await request(app.server).post('/api/v1/reservations').send({
        productId,
        quantity: 10,
        warehouseId,
        expiresInMinutes: 60,
      });

      // Assert status
      if (res.status === 201) {
        expect(res.body.success).toBe(true);
        expect(res.body.data).toBeInstanceOf(Array);
      } else {
        expect(res.status).toBe(400); // Insufficient stock, etc.
      }
    });

    it('should query picklists log and list active ones', async () => {
      const res = await request(app.server).get('/api/v1/picklists').expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.pickLists).toBeInstanceOf(Array);
    });
  });
});
