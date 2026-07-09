import { INotificationRepository } from '../../domain/repositories/notification.repository.interface.js';
import { Notification } from '../../domain/entities/notification.entity.js';
import { NotificationAttempt } from '../../domain/entities/notification-attempt.entity.js';
import { OutboxProcessor } from '../services/outbox-processor.service.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';

export interface CreateNotificationParams {
  recipientId: string;
  recipientContact: string;
  channel: 'EMAIL' | 'SMS' | 'PUSH' | 'WEBHOOK';
  title: string;
  content: string;
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
  sendAt?: Date;
  expiresAt?: Date;
  timezone?: string;
  maxRetries?: number;
}

export class NotificationUseCases {
  constructor(
    private readonly repo: INotificationRepository,
    private readonly outboxProcessor: OutboxProcessor,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async createNotification(params: CreateNotificationParams): Promise<Notification> {
    return this.txManager.execute(async () => {
      const notification = Notification.create({
        id: this.uuidGenerator.generate(),
        recipientId: params.recipientId,
        recipientContact: params.recipientContact,
        channel: params.channel,
        title: params.title,
        content: params.content,
        priority: params.priority ?? 'NORMAL',
        sendAt: params.sendAt ?? new Date(),
        expiresAt: params.expiresAt,
        timezone: params.timezone ?? 'UTC',
        maxRetries: params.maxRetries ?? 3,
      });
      await this.repo.saveNotification(notification);
      return notification;
    });
  }

  public async createBulkNotifications(items: CreateNotificationParams[]): Promise<Notification[]> {
    return this.txManager.execute(async () => {
      const created: Notification[] = [];
      for (const params of items) {
        const notification = Notification.create({
          id: this.uuidGenerator.generate(),
          recipientId: params.recipientId,
          recipientContact: params.recipientContact,
          channel: params.channel,
          title: params.title,
          content: params.content,
          priority: params.priority ?? 'NORMAL',
          sendAt: params.sendAt ?? new Date(),
          expiresAt: params.expiresAt,
          timezone: params.timezone ?? 'UTC',
          maxRetries: params.maxRetries ?? 3,
        });
        await this.repo.saveNotification(notification);
        created.push(notification);
      }
      return created;
    });
  }

  public async sendImmediate(_notificationId: string): Promise<void> {
    await this.outboxProcessor.processNext(1);
  }

  public async retryNotification(id: string): Promise<Notification> {
    return this.txManager.execute(async () => {
      const notification = await this.repo.findNotificationByIdWithLock(id);
      if (!notification) throw new Error(`Notification ${id} not found.`);
      notification.retry();
      await this.repo.saveNotification(notification);
      return notification;
    });
  }

  public async cancelNotification(id: string): Promise<Notification> {
    return this.txManager.execute(async () => {
      const notification = await this.repo.findNotificationByIdWithLock(id);
      if (!notification) throw new Error(`Notification ${id} not found.`);
      notification.cancel();
      await this.repo.saveNotification(notification);
      return notification;
    });
  }

  public async getNotification(id: string): Promise<Notification> {
    const notification = await this.repo.findNotificationById(id);
    if (!notification) throw new Error(`Notification ${id} not found.`);
    return notification;
  }

  public async listNotifications(params: {
    recipientId?: string;
    status?: string;
  }): Promise<Notification[]> {
    return this.repo.listNotifications(params);
  }

  public async getNotificationHistory(id: string): Promise<NotificationAttempt[]> {
    return this.repo.listAttemptsByNotificationId(id);
  }
}
