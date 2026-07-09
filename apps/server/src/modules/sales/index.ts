import { FastifyInstance } from 'fastify';
import { salesRoutes } from './interfaces/http/sales.routes.js';

/**
 * Sales Bounded Bounded Context Entrypoint
 * Exposes customer accounts, credit checking, and outbound sales orders.
 */
export async function salesModule(fastify: FastifyInstance) {
  fastify.get('/sales/health', async () => {
    return { module: 'sales', status: 'active' };
  });

  // Register sales and customer order routing
  await fastify.register(salesRoutes, { prefix: '/api/v1' });
}
