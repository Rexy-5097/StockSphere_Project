import { describe, it, expect } from 'vitest';
import { Notification } from './entities/notification.entity.js';
import { NotificationTemplate } from './entities/notification-template.entity.js';
import { NotificationPreferences } from './entities/notification-preferences.entity.js';

describe('Notification Domain Tests', () => {
  describe('Notification Entity', () => {
    const makeNotification = (overrides: Record<string, unknown> = {}) =>
      Notification.create({
        id: 'n-1',
        recipientId: 'u-1',
        recipientContact: 'user@example.com',
        channel: 'EMAIL',
        title: 'Hello',
        content: 'World',
        priority: 'NORMAL',
        sendAt: new Date(Date.now() - 1000),
        timezone: 'UTC',
        maxRetries: 3,
        ...overrides,
      } as Parameters<typeof Notification.create>[0]);

    it('should create a PENDING notification', () => {
      const n = makeNotification();
      expect(n.getStatus()).toBe('PENDING');
      expect(n.getRetryCount()).toBe(0);
    });

    it('canSend returns true for ready notification', () => {
      const n = makeNotification();
      expect(n.canSend()).toBe(true);
    });

    it('canSend returns false if sendAt is in the future', () => {
      const n = makeNotification({ sendAt: new Date(Date.now() + 60000) });
      expect(n.canSend()).toBe(false);
    });

    it('canSend returns false if expired', () => {
      const n = makeNotification({ expiresAt: new Date(Date.now() - 1000) });
      expect(n.canSend()).toBe(false);
    });

    it('transitions PENDING -> PROCESSING -> SENT', () => {
      const n = makeNotification();
      n.markProcessing('node-1');
      expect(n.getStatus()).toBe('PROCESSING');
      n.markSent('msg-123', 'node-1');
      expect(n.getStatus()).toBe('SENT');
      expect(n.getProviderMessageId()).toBe('msg-123');
    });

    it('increments retryCount on failure and resets to PENDING', () => {
      const n = makeNotification();
      n.markProcessing('node-1');
      n.markFailed('Network error');
      expect(n.getRetryCount()).toBe(1);
      expect(n.getStatus()).toBe('PENDING');
    });

    it('transitions to FAILED (DLQ) when maxRetries exhausted', () => {
      const n = makeNotification({ maxRetries: 2 });
      n.markProcessing('node-1');
      n.markFailed('err');
      // retryCount=1, status PENDING
      n.markProcessing('node-1');
      n.markFailed('err');
      // retryCount=2 >= maxRetries=2, status FAILED
      expect(n.getStatus()).toBe('FAILED');
      expect(n.getRetryCount()).toBe(2);
    });

    it('cancel transitions PENDING to CANCELLED', () => {
      const n = makeNotification();
      n.cancel();
      expect(n.getStatus()).toBe('CANCELLED');
    });

    it('retry resets FAILED notification back to PENDING', () => {
      const n = makeNotification({ maxRetries: 1 });
      n.markProcessing('node-1');
      n.markFailed('err');
      expect(n.getStatus()).toBe('FAILED');
      n.retry();
      expect(n.getStatus()).toBe('PENDING');
      expect(n.getRetryCount()).toBe(0);
    });
  });

  describe('NotificationTemplate Entity', () => {
    const makeTemplate = () =>
      NotificationTemplate.create({
        id: 't-1',
        name: 'ORDER_SHIPPED',
        version: 1,
        titleTemplate: 'Order {{orderId}} Shipped',
        contentTemplate: 'Your order {{orderId}} has been shipped to {{address}}.',
      });

    it('creates template with DRAFT status', () => {
      const t = makeTemplate();
      expect(t.getStatus()).toBe('DRAFT');
    });

    it('publishes a draft template', () => {
      const t = makeTemplate();
      t.publish();
      expect(t.getStatus()).toBe('PUBLISHED');
      expect(t.getPublishedAt()).toBeDefined();
    });

    it('archives a published template', () => {
      const t = makeTemplate();
      t.publish();
      t.archive();
      expect(t.getStatus()).toBe('ARCHIVED');
    });

    it('throws when publishing archived template', () => {
      const t = makeTemplate();
      t.publish();
      t.archive();
      expect(() => t.publish()).toThrow('Cannot publish an archived template.');
    });

    it('renders template variables correctly', () => {
      const t = makeTemplate();
      const rendered = t.render({ orderId: 'ORD-001', address: '123 Main St' });
      expect(rendered.title).toBe('Order ORD-001 Shipped');
      expect(rendered.content).toBe('Your order ORD-001 has been shipped to 123 Main St.');
    });

    it('leaves unresolved variables as placeholders', () => {
      const t = makeTemplate();
      const rendered = t.render({ orderId: 'ORD-001' });
      expect(rendered.content).toContain('{{address}}');
    });
  });

  describe('NotificationPreferences Entity', () => {
    it('creates with default preferences', () => {
      const prefs = NotificationPreferences.create('user-1', 'pref-1');
      expect(prefs.isChannelEnabled('Security', 'EMAIL')).toBe(true);
      expect(prefs.isChannelEnabled('Inventory', 'SMS')).toBe(false);
    });

    it('updates channel preferences per category', () => {
      const prefs = NotificationPreferences.create('user-1', 'pref-1');
      prefs.updatePreferences('Inventory', { sms: true });
      expect(prefs.isChannelEnabled('Inventory', 'SMS')).toBe(true);
    });

    it('webhook requires webhookUrl to be set', () => {
      const prefs = NotificationPreferences.create('user-1', 'pref-1');
      expect(prefs.isChannelEnabled('Security', 'WEBHOOK')).toBe(false);
      prefs.updateWebhookUrl('https://example.com/hook');
      expect(prefs.isChannelEnabled('Security', 'WEBHOOK')).toBe(true);
    });
  });
});
