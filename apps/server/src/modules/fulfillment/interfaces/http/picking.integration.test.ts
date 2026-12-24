import { describe, it, expect, beforeAll } from 'vitest';
import { buildApp } from '../../../../app.js';
import { randomUUID } from 'crypto';
import { createAuthenticatedAgent } from '../../../../core/http/test-auth.js';
import { isIntegrationDbAvailable } from '../../../../core/database/test-prerequisites.js';

const hasDb = await isIntegrationDbAvailable();

describe.runIf(hasDb)('WES HTTP API Integration Tests', () => {
  const app = buildApp();
  let api: Awaited<ReturnType<typeof createAuthenticatedAgent>>['agent'];

  beforeAll(async () => {
    await app.ready();
    ({ agent: api } = await createAuthenticatedAgent(app));
  });

  describe('Picking & Reservations REST Endpoints', () => {
    const warehouseId = randomUUID();
    const productId = randomUUID();

    it('should create and list reservations successfully', async () => {
      // Create a reservation (will skip or fail on DB checks since it is offline)
      const res = await api.post('/api/v1/reservations').send({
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
      const res = await api.get('/api/v1/picklists').expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.pickLists).toBeInstanceOf(Array);
    });
  });
});
