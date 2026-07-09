import { FastifyInstance } from 'fastify';
import { inventoryRoutes } from './interfaces/http/inventory.routes.js';

/**
 * Inventory Module Entrypoint
 * Flagship bounded context — stock tracking, movements, adjustments, and analytics.
 */
export async function inventoryModule(fastify: FastifyInstance) {
  fastify.register(inventoryRoutes);
}
