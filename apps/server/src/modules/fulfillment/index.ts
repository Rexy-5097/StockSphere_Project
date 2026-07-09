import { FastifyInstance } from 'fastify';
import { pickingRoutes } from './interfaces/http/picking.routes.js';

/**
 * Fulfillment Module Entrypoint
 * Exposes picking, packing, and putaway routing.
 */
export async function fulfillmentModule(fastify: FastifyInstance) {
  fastify.get('/fulfillment/health', async () => {
    return { module: 'fulfillment', status: 'active' };
  });

  // Register picking, packing, and reservation routes
  await fastify.register(pickingRoutes, { prefix: '/api/v1' });
}
