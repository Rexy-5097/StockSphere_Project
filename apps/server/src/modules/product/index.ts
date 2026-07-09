import { FastifyInstance } from 'fastify';
import { productRoutes } from './interfaces/http/product.routes.js';

/**
 * Product Module Entrypoint
 * Exposes product catalog and categories routing.
 */
export async function productModule(fastify: FastifyInstance) {
  fastify.get('/product/health', async () => {
    return { module: 'product', status: 'active' };
  });

  // Mount Bounded Context REST routes
  fastify.register(productRoutes);
}
