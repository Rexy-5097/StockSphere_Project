import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NotificationUseCases } from './notification.usecases.js';
import { TemplateUseCases } from './template.usecases.js';
import { PreferencesUseCases } from './preferences.usecases.js';
import { Notification } from '../../domain/entities/notification.entity.js';
import { NotificationTemplate } from '../../domain/entities/notification-template.entity.js';
import { NotificationPreferences } from '../../domain/entities/notification-preferences.entity.js';
import { NotificationAttempt } from '../../domain/entities/notification-attempt.entity.js';
import { INotificationRepository } from '../../domain/repositories/notification.repository.interface.js';
import { OutboxProcessor } from '../services/outbox-processor.service.js';
import {
  IEmailProvider,
  ISmsProvider,
  IPushProvider,
  IWebhookProvider,
} from '../../domain/providers/notification-provider.interface.js';

describe('Notification Use Cases Tests', () => {
  let mockRepo: INotificationRepository;
  let notificationUseCases: NotificationUseCases;
  let templateUseCases: TemplateUseCases;
  let preferencesUseCases: PreferencesUseCases;
  let outboxProcessor: OutboxProcessor;

  beforeEach(() => {
    interface TestStore {
      notifications: Map<string, Notification>;
      templates: Map<string, NotificationTemplate>;
      preferences: Map<string, NotificationPreferences>;
      attempts: Array<NotificationAttempt>;
    }

    const store: TestStore = {
      notifications: new Map(),
      templates: new Map(),
      preferences: new Map(),
      attempts: [],
    };

    mockRepo = {
      saveTemplate: vi.fn().mockImplementation(async (t: NotificationTemplate) => {
        store.templates.set(t.getId(), t);
      }),
      findTemplateById: vi
        .fn()
        .mockImplementation(async (id: string) => store.templates.get(id) ?? null),
      findTemplateByNameAndVersion: vi
        .fn()
        .mockImplementation(async (name: string, version: number) => {
          for (const t of store.templates.values()) {
            if (t.getName() === name && t.getVersion() === version) return t;
          }
          return null;
        }),
      findPublishedTemplateByName: vi.fn().mockImplementation(async (name: string) => {
        for (const t of store.templates.values()) {
          if (t.getName() === name && t.getStatus() === 'PUBLISHED') return t;
        }
        return null;
      }),
      listTemplates: vi.fn().mockImplementation(async () => Array.from(store.templates.values())),
      listTemplateVersions: vi
        .fn()
        .mockImplementation(async (name: string) =>
          Array.from(store.templates.values()).filter((t) => t.getName() === name)
        ),
      savePreferences: vi.fn().mockImplementation(async (p: NotificationPreferences) => {
        store.preferences.set(p.getUserId(), p);
      }),
      findPreferencesByUserId: vi
        .fn()
        .mockImplementation(async (userId: string) => store.preferences.get(userId) ?? null),
      saveNotification: vi.fn().mockImplementation(async (n: Notification) => {
        store.notifications.set(n.getId(), n);
      }),
      findNotificationById: vi
        .fn()
        .mockImplementation(async (id: string) => store.notifications.get(id) ?? null),
      findNotificationByIdWithLock: vi
        .fn()
        .mockImplementation(async (id: string) => store.notifications.get(id) ?? null),
      listNotifications: vi
        .fn()
        .mockImplementation(async () => Array.from(store.notifications.values())),
      listPendingNotificationsForProcessing: vi.fn().mockImplementation(async (limit: number) =>
        Array.from(store.notifications.values())
          .filter((n) => n.canSend())
          .slice(0, limit)
      ),
      saveAttempt: vi.fn().mockImplementation(async (a: NotificationAttempt) => {
        store.attempts.push(a);
      }),
      listAttemptsByNotificationId: vi
        .fn()
        .mockImplementation(async (nId: string) =>
          store.attempts.filter((a) => a.getNotificationId() === nId)
        ),
      saveAuditHistory: vi.fn(),
    };

    const mockEmailProvider: IEmailProvider = {
      sendEmail: vi
        .fn()
        .mockResolvedValue({ providerMessageId: 'email-msg-1', responseCode: '250' }),
    };
    const mockSmsProvider: ISmsProvider = {
      sendSms: vi.fn().mockResolvedValue({ providerMessageId: 'sms-msg-1', responseCode: '200' }),
    };
    const mockPushProvider: IPushProvider = {
      sendPush: vi.fn().mockResolvedValue({ providerMessageId: 'push-msg-1', responseCode: '200' }),
    };
    const mockWebhookProvider: IWebhookProvider = {
      sendWebhook: vi
        .fn()
        .mockResolvedValue({ providerMessageId: 'webhook-msg-1', responseCode: '200' }),
    };

    const txManager = { execute: async <T>(fn: () => Promise<T>) => fn() };
    const uuidGenerator = { generate: () => crypto.randomUUID() };

    outboxProcessor = new OutboxProcessor(
      mockRepo,
      mockEmailProvider,
      mockSmsProvider,
      mockPushProvider,
      mockWebhookProvider
    );
    notificationUseCases = new NotificationUseCases(
      mockRepo,
      outboxProcessor,
      txManager,
      uuidGenerator
    );
    templateUseCases = new TemplateUseCases(mockRepo, txManager, uuidGenerator);
    preferencesUseCases = new PreferencesUseCases(mockRepo, txManager, uuidGenerator);
  });

  describe('Template Use Cases', () => {
    it('creates and publishes a template', async () => {
      const template = await templateUseCases.createTemplate({
        name: 'USER_WELCOME',
        version: 1,
        titleTemplate: 'Welcome {{name}}',
        contentTemplate: 'Hi {{name}}, welcome!',
      });
      expect(template.getStatus()).toBe('DRAFT');

      await templateUseCases.publishTemplate(template.getId());
      const updated = await templateUseCases.getTemplate(template.getId());
      expect(updated.getStatus()).toBe('PUBLISHED');
    });

    it('throws if duplicate name/version', async () => {
      await templateUseCases.createTemplate({
        name: 'DUP',
        version: 1,
        titleTemplate: 'T',
        contentTemplate: 'C',
      });
      await expect(
        templateUseCases.createTemplate({
          name: 'DUP',
          version: 1,
          titleTemplate: 'T2',
          contentTemplate: 'C2',
        })
      ).rejects.toThrow();
    });
  });

  describe('Preferences Use Cases', () => {
    it('creates default preferences for new user', async () => {
      const prefs = await preferencesUseCases.getOrCreatePreferences('user-new');
      expect(prefs.getUserId()).toBe('user-new');
      expect(prefs.isChannelEnabled('Security', 'EMAIL')).toBe(true);
    });

    it('updates channel preferences', async () => {
      await preferencesUseCases.getOrCreatePreferences('user-1');
      const updated = await preferencesUseCases.updatePreferences('user-1', {
        category: 'Inventory',
        channels: { sms: true },
      });
      expect(updated.isChannelEnabled('Inventory', 'SMS')).toBe(true);
    });
  });

  describe('Notification Use Cases', () => {
    it('creates a notification in PENDING status', async () => {
      const n = await notificationUseCases.createNotification({
        recipientId: 'u-1',
        recipientContact: 'user@test.com',
        channel: 'EMAIL',
        title: 'Test',
        content: 'Body',
        priority: 'HIGH',
      });
      expect(n.getStatus()).toBe('PENDING');
      expect(n.getPriority()).toBe('HIGH');
    });

    it('creates bulk notifications', async () => {
      const notifications = await notificationUseCases.createBulkNotifications([
        {
          recipientId: 'u-1',
          recipientContact: 'a@test.com',
          channel: 'EMAIL',
          title: 'T1',
          content: 'C1',
        },
        {
          recipientId: 'u-2',
          recipientContact: 'b@test.com',
          channel: 'SMS',
          title: 'T2',
          content: 'C2',
        },
      ]);
      expect(notifications).toHaveLength(2);
    });

    it('outbox processor dispatches PENDING notifications and marks SENT', async () => {
      await notificationUseCases.createNotification({
        recipientId: 'u-1',
        recipientContact: 'user@test.com',
        channel: 'EMAIL',
        title: 'Ship',
        content: 'Your item shipped.',
      });
      await outboxProcessor.processNext(10);
      const list = await notificationUseCases.listNotifications({ status: 'SENT' });
      expect(list.some((n) => n.getStatus() === 'SENT')).toBe(true);
    });

    it('cancels a PENDING notification', async () => {
      const n = await notificationUseCases.createNotification({
        recipientId: 'u-1',
        recipientContact: 'user@test.com',
        channel: 'EMAIL',
        title: 'T',
        content: 'C',
      });
      const cancelled = await notificationUseCases.cancelNotification(n.getId());
      expect(cancelled.getStatus()).toBe('CANCELLED');
    });

    it('retries a FAILED notification', async () => {
      const n = Notification.create({
        id: crypto.randomUUID(),
        recipientId: 'u-1',
        recipientContact: 'user@test.com',
        channel: 'EMAIL',
        title: 'T',
        content: 'C',
        priority: 'NORMAL',
        sendAt: new Date(),
        timezone: 'UTC',
        maxRetries: 1,
      });
      // force FAILED state
      n.markProcessing('node');
      n.markFailed('error');
      await mockRepo.saveNotification(n);

      const retried = await notificationUseCases.retryNotification(n.getId());
      expect(retried.getStatus()).toBe('PENDING');
      expect(retried.getRetryCount()).toBe(0);
    });
  });
});
