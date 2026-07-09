import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import request from 'supertest';
import { ApiResponse } from './response.js';
import { RequestValidator } from './validation.js';
import { z } from 'zod';
import {
  requestContextPlugin,
  securityHeadersPlugin,
  rateLimitPlugin,
  requestContextStorage,
} from './middleware.js';
import { globalErrorHandler } from './error-handler.js';
import { openApiPlugin } from './openapi.js';

describe('HTTP Platform Foundation Infrastructure Tests', () => {
  describe('API Envelopes', () => {
    it('should build a valid success envelope structure', () => {
      const meta = { requestId: 'req-1', correlationId: 'corr-1', timestamp: 'now' };
      const env = ApiResponse.success({ val: 42 }, meta);

      expect(env.success).toBe(true);
      expect(env.data).toEqual({ val: 42 });
      expect(env.meta).toEqual(meta);
    });

    it('should build a valid error envelope structure', () => {
      const meta = { requestId: 'req-2', correlationId: 'corr-2', timestamp: 'now' };
      const env = ApiResponse.error('ERR_CODE', 'Error Message', meta, [{ message: 'bad' }]);

      expect(env.success).toBe(false);
      expect(env.error.code).toBe('ERR_CODE');
      expect(env.error.details).toEqual([{ message: 'bad' }]);
    });
  });

  describe('Zod Validation Helper', () => {
    it('should parse valid body data successfully', () => {
      const schema = z.object({ count: z.number() });
      const res = RequestValidator.validateBody(schema, { count: 12 });

      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.count).toBe(12);
      }
    });

    it('should return parsed details for invalid body formats', () => {
      const schema = z.object({ count: z.number() });
      const res = RequestValidator.validateBody(schema, { count: 'not-number' });

      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.details).toHaveLength(1);
        expect(res.details[0].path).toBe('count');
      }
    });
  });

  describe('Fastify Middlewares & Exceptions', () => {
    const buildTestApp = () => {
      const app = Fastify({ logger: false });
      app.setErrorHandler(globalErrorHandler);
      app.register(requestContextPlugin);
      app.register(securityHeadersPlugin);
      app.register(rateLimitPlugin);
      app.register(openApiPlugin);

      app.get('/test', async (_req, _reply) => {
        const store = requestContextStorage.getStore();
        return {
          msg: 'ok',
          context: store,
        };
      });

      app.get('/trigger-error', async () => {
        throw new Error('Test unhandled throw');
      });

      return app;
    };

    it('should inject Request ID & Correlation ID headers and propagate context', async () => {
      const app = buildTestApp();
      await app.ready();

      const res = await request(app.server)
        .get('/test')
        .set('X-Request-Id', 'custom-req-id')
        .expect(200);

      expect(res.headers).toHaveProperty('x-request-id', 'custom-req-id');
      expect(res.headers).toHaveProperty('x-correlation-id', 'custom-req-id');
      expect(res.body.context.requestId).toBe('custom-req-id');
      await app.close();
    });

    it('should append security headers automatically on all responses', async () => {
      const app = buildTestApp();
      await app.ready();

      const res = await request(app.server).get('/test').expect(200);

      expect(res.headers).toHaveProperty('content-security-policy');
      expect(res.headers).toHaveProperty('x-frame-options', 'DENY');
      expect(res.headers).toHaveProperty('x-content-type-options', 'nosniff');
      await app.close();
    });

    it('should catch unhandled exceptions and map them to standard 500 error envelope', async () => {
      const app = buildTestApp();
      await app.ready();

      const res = await request(app.server).get('/trigger-error').expect(500);

      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
      expect(res.body.meta).toHaveProperty('requestId');
      await app.close();
    });

    it('should render interactive Scalar docs layout (GET /docs)', async () => {
      const app = buildTestApp();
      await app.ready();

      const res = await request(app.server).get('/docs').expect(200);

      expect(res.text).toContain(
        '<script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference"></script>'
      );
      await app.close();
    });
  });
});
