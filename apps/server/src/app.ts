import Fastify, { FastifyInstance } from 'fastify';
import { envConfig } from './core/config/env.config.js';
import cors from '@fastify/cors';
import compress from '@fastify/compress';

// Import monorepo modules (Refined Contexts)
import { iamModule } from './modules/iam/index.js';
import { warehouseModule } from './modules/warehouse/index.js';
import { productModule } from './modules/product/index.js';
import { inventoryModule } from './modules/inventory/index.js';
import { purchaseModule } from './modules/purchase/index.js';
import { reportsModule } from './modules/reports/index.js';
import { aiModule } from './modules/ai/index.js';
import { salesModule } from './modules/sales/index.js';
import { fulfillmentModule } from './modules/fulfillment/index.js';
import { filesModule } from './modules/files/index.js';
import { notificationsModule } from './modules/notifications/index.js';

// Import Core Platform Foundation
import { globalErrorHandler } from './core/http/error-handler.js';
import {
  requestContextPlugin,
  securityHeadersPlugin,
  rateLimitPlugin,
} from './core/http/middleware.js';
import { openApiPlugin } from './core/http/openapi.js';
import { registerGracefulShutdown } from './core/http/shutdown.js';
import { checkLiveness, checkReadiness } from './core/http/health.js';
import { RepositoryMetricsCollector } from './core/http/metrics.js';

export function buildApp(): FastifyInstance {
  const fastify = Fastify({
    logger: {
      level: process.env.LOG_LEVEL || (envConfig.NODE_ENV === 'production' ? 'info' : 'debug'),
      transport:
        envConfig.NODE_ENV === 'development'
          ? {
              target: 'pino-pretty',
              options: { colorize: true },
            }
          : undefined,
    },
  });

  // Register Global Exception Handler
  fastify.setErrorHandler(globalErrorHandler);

  // Register CORS
  fastify.register(cors, {
    origin: envConfig.NODE_ENV === 'production' ? false : true, // Enforce strict CORS in production
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-request-id', 'x-correlation-id'],
  });

  // Register Gzip/Brotli Compression
  fastify.register(compress, { global: true });

  // Register Platform Foundation Middleware
  fastify.register(requestContextPlugin);
  fastify.register(securityHeadersPlugin);
  fastify.register(rateLimitPlugin);

  // Register Scalar API Documentation
  fastify.register(openApiPlugin);

  // Register Core Modules (Explicit Boundaries)
  fastify.register(iamModule, { prefix: '/api/v1' });
  fastify.register(warehouseModule, { prefix: '/api/v1' });
  fastify.register(productModule, { prefix: '/api/v1' });
  fastify.register(inventoryModule, { prefix: '/api/v1' });
  fastify.register(purchaseModule, { prefix: '/api/v1' });
  fastify.register(reportsModule, { prefix: '/api/v1' });
  fastify.register(aiModule, { prefix: '/api/v1' });
  fastify.register(salesModule, { prefix: '/api/v1' });
  fastify.register(fulfillmentModule, { prefix: '/api/v1' });
  fastify.register(notificationsModule, { prefix: '/api/v1' });
  fastify.register(filesModule, { prefix: '/api/v1' });

  // Liveness Check
  fastify.get('/health', async () => {
    return checkLiveness();
  });

  // Readiness Check (Aggregated services connectivity)
  fastify.get('/ready', async (_request, reply) => {
    const report = await checkReadiness();
    if (report.status === 'unhealthy') {
      return reply.status(503).send(report);
    }
    return reply.status(200).send(report);
  });

  // Prometheus Metrics Exposition Endpoint
  fastify.get('/metrics', async (_request, reply) => {
    const metricsStr = RepositoryMetricsCollector.formatPrometheusMetrics();
    return reply
      .header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
      .send(metricsStr);
  });

  // Hook Graceful Shutdown Hooks
  registerGracefulShutdown(fastify);

  return fastify;
}
