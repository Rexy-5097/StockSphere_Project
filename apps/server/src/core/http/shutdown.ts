import { FastifyInstance } from 'fastify';
import { pgClient } from '../database/db.js';
import { pino } from 'pino';

const logger = pino({ name: 'graceful-shutdown' });

export function registerGracefulShutdown(fastify: FastifyInstance): void {
  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}. Starting graceful shutdown sequence...`);

    // 1. Close Fastify Server (stops accepting new connections)
    try {
      await fastify.close();
      logger.info('Fastify server closed successfully.');
    } catch (err) {
      logger.error({ err }, 'Error during Fastify server closure');
    }

    // 2. Terminate Database Pool Connections
    try {
      await pgClient.end();
      logger.info('Postgres connection pool terminated.');
    } catch (err) {
      logger.error({ err }, 'Error closing Postgres connection pool');
    }

    logger.info('Graceful shutdown completed. Exiting process.');
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
