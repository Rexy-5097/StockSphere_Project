import { FastifyInstance } from 'fastify';
import { purchaseRoutes } from './interfaces/http/purchase.routes.js';

/**
 * Purchase Module Entrypoint
 * Exposes vendors, purchase orders, and receiving routing.
 */
export async function purchaseModule(fastify: FastifyInstance) {
  fastify.register(purchaseRoutes);
}
