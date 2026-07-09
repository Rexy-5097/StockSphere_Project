import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { NotificationRepositoryAdapter } from '../../infrastructure/persistence/notification.repository.adapter.js';
import { DrizzleTransactionManager } from '../../../../core/database/drizzle-transaction.manager.js';
import { UUIDGenerator } from '../../../../core/application/uuid-generator.js';
import { EmailProvider } from '../../infrastructure/providers/email.provider.js';
import { SmsProvider } from '../../infrastructure/providers/sms.provider.js';
import { PushProvider } from '../../infrastructure/providers/push.provider.js';
import { WebhookProvider } from '../../infrastructure/providers/webhook.provider.js';
import { OutboxProcessor } from '../../application/services/outbox-processor.service.js';
import { TemplateUseCases } from '../../application/usecases/template.usecases.js';
import { PreferencesUseCases } from '../../application/usecases/preferences.usecases.js';
import { NotificationUseCases } from '../../application/usecases/notification.usecases.js';
import { authenticate, AuthenticatedRequest } from '../../../../core/http/auth.middleware.js';

// Initialise infrastructure
const repo = new NotificationRepositoryAdapter();
const txManager = new DrizzleTransactionManager();
const uuidGenerator = new UUIDGenerator();

// Providers
const emailProvider = new EmailProvider();
const smsProvider = new SmsProvider();
const pushProvider = new PushProvider();
const webhookProvider = new WebhookProvider();

// Services
const outboxProcessor = new OutboxProcessor(
  repo,
  emailProvider,
  smsProvider,
  pushProvider,
  webhookProvider
);

// Use Cases
const templateUseCases = new TemplateUseCases(repo, txManager, uuidGenerator);
const preferencesUseCases = new PreferencesUseCases(repo, txManager, uuidGenerator);
const notificationUseCases = new NotificationUseCases(
  repo,
  outboxProcessor,
  txManager,
  uuidGenerator
);

export async function notificationRoutes(fastify: FastifyInstance) {
  // --- Notifications ---

  fastify.post('/notifications', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      recipientId: z.string(),
      recipientContact: z.string(),
      channel: z.enum(['EMAIL', 'SMS', 'PUSH', 'WEBHOOK']),
      title: z.string(),
      content: z.string(),
      priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'CRITICAL']).optional(),
      sendAt: z.string().datetime().optional(),
      expiresAt: z.string().datetime().optional(),
      timezone: z.string().optional(),
      maxRetries: z.number().int().min(0).max(10).optional(),
    });
    const parsed = schema.parse(request.body);
    const notification = await notificationUseCases.createNotification({
      ...parsed,
      sendAt: parsed.sendAt ? new Date(parsed.sendAt) : undefined,
      expiresAt: parsed.expiresAt ? new Date(parsed.expiresAt) : undefined,
    });
    return { data: { id: notification.getId(), status: notification.getStatus() } };
  });

  fastify.post('/notifications/bulk', { preHandler: authenticate }, async (request) => {
    const itemSchema = z.object({
      recipientId: z.string(),
      recipientContact: z.string(),
      channel: z.enum(['EMAIL', 'SMS', 'PUSH', 'WEBHOOK']),
      title: z.string(),
      content: z.string(),
      priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'CRITICAL']).optional(),
      sendAt: z.string().datetime().optional(),
      expiresAt: z.string().datetime().optional(),
      timezone: z.string().optional(),
      maxRetries: z.number().int().min(0).max(10).optional(),
    });
    const schema = z.object({ items: z.array(itemSchema).min(1).max(100) });
    const parsed = schema.parse(request.body);
    const created = await notificationUseCases.createBulkNotifications(
      parsed.items.map((item) => ({
        ...item,
        sendAt: item.sendAt ? new Date(item.sendAt) : undefined,
        expiresAt: item.expiresAt ? new Date(item.expiresAt) : undefined,
      }))
    );
    return { data: { count: created.length, ids: created.map((n) => n.getId()) } };
  });

  fastify.get('/notifications', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      recipientId: z.string().optional(),
      status: z.string().optional(),
    });
    const parsed = schema.parse(request.query);
    const list = await notificationUseCases.listNotifications(parsed);
    return {
      data: list.map((n) => ({
        id: n.getId(),
        recipientId: n.getRecipientId(),
        channel: n.getChannel(),
        title: n.getTitle(),
        priority: n.getPriority(),
        status: n.getStatus(),
        retryCount: n.getRetryCount(),
        sendAt: n.getSendAt(),
        createdAt: n.getCreatedAt(),
      })),
    };
  });

  fastify.get('/notifications/:id', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const { id } = paramsSchema.parse(request.params);
    const notification = await notificationUseCases.getNotification(id);
    return {
      data: {
        id: notification.getId(),
        recipientId: notification.getRecipientId(),
        recipientContact: notification.getRecipientContact(),
        channel: notification.getChannel(),
        title: notification.getTitle(),
        content: notification.getContent(),
        priority: notification.getPriority(),
        status: notification.getStatus(),
        retryCount: notification.getRetryCount(),
        maxRetries: notification.getMaxRetries(),
        providerMessageId: notification.getProviderMessageId(),
        sendAt: notification.getSendAt(),
        expiresAt: notification.getExpiresAt(),
        lastAttemptAt: notification.getLastAttemptAt(),
        createdAt: notification.getCreatedAt(),
        updatedAt: notification.getUpdatedAt(),
      },
    };
  });

  fastify.get('/notifications/:id/history', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const { id } = paramsSchema.parse(request.params);
    const attempts = await notificationUseCases.getNotificationHistory(id);
    return {
      data: attempts.map((a) => ({
        id: a.getId(),
        attemptNumber: a.getAttemptNumber(),
        status: a.getStatus(),
        errorMessage: a.getErrorMessage(),
        responseCode: a.getResponseCode(),
        latencyMs: a.getLatencyMs(),
        createdAt: a.getCreatedAt(),
      })),
    };
  });

  fastify.post('/notifications/:id/retry', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const { id } = paramsSchema.parse(request.params);
    const notification = await notificationUseCases.retryNotification(id);
    return { data: { id: notification.getId(), status: notification.getStatus() } };
  });

  fastify.post('/notifications/:id/cancel', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const { id } = paramsSchema.parse(request.params);
    const notification = await notificationUseCases.cancelNotification(id);
    return { data: { id: notification.getId(), status: notification.getStatus() } };
  });

  // --- Templates ---

  fastify.get('/templates', { preHandler: authenticate }, async () => {
    const list = await templateUseCases.listTemplates();
    return {
      data: list.map((t) => ({
        id: t.getId(),
        name: t.getName(),
        version: t.getVersion(),
        status: t.getStatus(),
        publishedAt: t.getPublishedAt(),
      })),
    };
  });

  fastify.post('/templates', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      name: z.string().min(2).max(100),
      version: z.number().int().min(1).default(1),
      titleTemplate: z.string(),
      contentTemplate: z.string(),
    });
    const parsed = schema.parse(request.body);
    const template = await templateUseCases.createTemplate(parsed);
    return {
      data: { id: template.getId(), name: template.getName(), version: template.getVersion() },
    };
  });

  fastify.get('/templates/:id', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const { id } = paramsSchema.parse(request.params);
    const template = await templateUseCases.getTemplate(id);
    return {
      data: {
        id: template.getId(),
        name: template.getName(),
        version: template.getVersion(),
        status: template.getStatus(),
        titleTemplate: template.getTitleTemplate(),
        contentTemplate: template.getContentTemplate(),
        publishedAt: template.getPublishedAt(),
      },
    };
  });

  fastify.get('/templates/:name/versions', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ name: z.string() });
    const { name } = paramsSchema.parse(request.params);
    const versions = await templateUseCases.listTemplateVersions(name);
    return {
      data: versions.map((t) => ({
        id: t.getId(),
        version: t.getVersion(),
        status: t.getStatus(),
      })),
    };
  });

  fastify.post('/templates/:id/publish', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const { id } = paramsSchema.parse(request.params);
    const template = await templateUseCases.publishTemplate(id);
    return {
      data: {
        id: template.getId(),
        status: template.getStatus(),
        publishedAt: template.getPublishedAt(),
      },
    };
  });

  fastify.post('/templates/:id/archive', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const { id } = paramsSchema.parse(request.params);
    const template = await templateUseCases.archiveTemplate(id);
    return { data: { id: template.getId(), status: template.getStatus() } };
  });

  // --- Preferences ---

  fastify.get('/preferences', { preHandler: authenticate }, async (request) => {
    const req = request as unknown as AuthenticatedRequest;
    const userId = req.user!.userId;
    const prefs = await preferencesUseCases.getOrCreatePreferences(userId);
    return {
      data: {
        userId: prefs.getUserId(),
        preferences: prefs.getPreferencesJson(),
        webhookUrl: prefs.getWebhookUrl(),
      },
    };
  });

  fastify.patch('/preferences', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      category: z.enum(['Security', 'Inventory', 'Procurement', 'Sales', 'System']),
      channels: z.object({
        email: z.boolean().optional(),
        sms: z.boolean().optional(),
        push: z.boolean().optional(),
        webhook: z.boolean().optional(),
      }),
      webhookUrl: z.string().url().optional(),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const userId = req.user!.userId;
    const prefs = await preferencesUseCases.updatePreferences(userId, {
      category: parsed.category,
      channels: parsed.channels,
      webhookUrl: parsed.webhookUrl,
    });
    return {
      data: {
        userId: prefs.getUserId(),
        preferences: prefs.getPreferencesJson(),
        webhookUrl: prefs.getWebhookUrl(),
      },
    };
  });
}
