import { FastifyInstance } from 'fastify';
import { notificationRoutes } from './interfaces/http/notification.routes.js';
import { OutboxScheduler } from './application/services/outbox-scheduler.js';

export async function notificationsModule(fastify: FastifyInstance) {
  const scheduler = new OutboxScheduler();

  fastify.addHook('onReady', async () => {
    if (process.env.NODE_ENV !== 'test') {
      scheduler.start();
    }
  });

  fastify.addHook('onClose', async () => {
    if (process.env.NODE_ENV !== 'test') {
      await scheduler.stop();
    }
  });

  fastify.get('/notifications/health', async () => {
    return { module: 'notifications', status: 'active' };
  });

  await fastify.register(notificationRoutes, { prefix: '/api/v1' });
}
