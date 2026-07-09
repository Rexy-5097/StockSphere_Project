import { FastifyInstance } from 'fastify';
import analyticsRoutes from './interfaces/http/analytics.routes.js';
import savedReportsRoutes from './interfaces/http/saved-reports.routes.js';

/**
 * Reports Module Entrypoint
 * Registers the Analytics Engine and Saved Reports sub-modules.
 * All routes are prefixed with /api/v1 by the parent app.ts registration.
 */
export async function reportsModule(fastify: FastifyInstance) {
  await fastify.register(analyticsRoutes);
  await fastify.register(savedReportsRoutes);

  fastify.get('/analytics/health', async () => ({
    module: 'analytics',
    status: 'active',
    version: '6A',
  }));
}
