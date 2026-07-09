import { FastifyInstance } from 'fastify';
import { fileRoutes } from './interfaces/http/file.routes.js';

/**
 * Files Module Entrypoint
 * Exposes file and folder management routes.
 */
export async function filesModule(fastify: FastifyInstance) {
  fastify.get('/files/health', async () => {
    return { module: 'files', status: 'active' };
  });

  await fastify.register(fileRoutes, { prefix: '/api/v1' });
}
