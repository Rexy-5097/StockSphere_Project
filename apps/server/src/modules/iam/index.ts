import { FastifyInstance } from 'fastify';
import { iamRoutes } from './interfaces/http/iam.routes.js';

/**
 * IAM Module Entrypoint
 * Exposes identity and access management routes.
 */
export async function iamModule(fastify: FastifyInstance) {
  fastify.get('/iam/health', async () => {
    return { module: 'iam', status: 'active' };
  });

  await fastify.register(iamRoutes, { prefix: '/api/v1' });
}
