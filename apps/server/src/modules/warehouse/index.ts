import { FastifyInstance } from 'fastify';
import { warehouseRoutes } from './interfaces/http/warehouse.routes.js';

/**
 * Warehouse Module Entrypoint
 * Exposes physical warehouse layouts, zones, and bins.
 */
export async function warehouseModule(fastify: FastifyInstance) {
  fastify.get('/warehouse/health', async () => {
    return { module: 'warehouse', status: 'active' };
  });

  // Register HTTP routes
  await fastify.register(warehouseRoutes);
}
