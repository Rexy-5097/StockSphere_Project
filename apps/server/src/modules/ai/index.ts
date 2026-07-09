import { FastifyInstance } from 'fastify';
import { aiRoutes } from './interfaces/http/ai.routes.js';

/**
 * AI Module Entrypoint
 * Bridges demand forecasting, inventory intelligence, and anomaly detection
 * to the Python FastAPI AI microservice.
 */
export async function aiModule(fastify: FastifyInstance) {
  await fastify.register(aiRoutes);
}
