import { randomUUID } from 'crypto';
import { INotificationRepository } from '../../domain/repositories/notification.repository.interface.js';
import { Notification } from '../../domain/entities/notification.entity.js';
import { NotificationAttempt } from '../../domain/entities/notification-attempt.entity.js';
import {
  IEmailProvider,
  ISmsProvider,
  IPushProvider,
  IWebhookProvider,
} from '../../domain/providers/notification-provider.interface.js';

export class OutboxProcessor {
  constructor(
    private readonly repo: INotificationRepository,
    private readonly emailProvider: IEmailProvider,
    private readonly smsProvider: ISmsProvider,
    private readonly pushProvider: IPushProvider,
    private readonly webhookProvider: IWebhookProvider,
    private readonly processingNode: string = 'node-1'
  ) {}

  public async processNext(batchSize = 10): Promise<void> {
    const pending = await this.repo.listPendingNotificationsForProcessing(batchSize);
    for (const notification of pending) {
      await this.dispatch(notification);
    }
  }

  private async dispatch(notification: Notification): Promise<void> {
    const startTime = Date.now();
    notification.markProcessing(this.processingNode);
    await this.repo.saveNotification(notification);

    try {
      let result;
      switch (notification.getChannel()) {
        case 'EMAIL':
          result = await this.emailProvider.sendEmail(
            notification.getRecipientContact(),
            notification.getTitle(),
            notification.getContent()
          );
          break;
        case 'SMS':
          result = await this.smsProvider.sendSms(
            notification.getRecipientContact(),
            notification.getContent()
          );
          break;
        case 'PUSH':
          result = await this.pushProvider.sendPush(
            notification.getRecipientContact(),
            notification.getTitle(),
            notification.getContent()
          );
          break;
        case 'WEBHOOK':
          result = await this.webhookProvider.sendWebhook(notification.getRecipientContact(), {
            notificationId: notification.getId(),
            title: notification.getTitle(),
            content: notification.getContent(),
            priority: notification.getPriority(),
          });
          break;
        default:
          throw new Error(`Unknown channel: ${notification.getChannel()}`);
      }

      notification.markSent(result.providerMessageId, this.processingNode);
      await this.repo.saveNotification(notification);

      const attempt = NotificationAttempt.create({
        id: randomUUID(),
        notificationId: notification.getId(),
        attemptNumber: notification.getRetryCount() + 1,
        status: 'SENT',
        responseCode: result.responseCode,
        latencyMs: Date.now() - startTime,
      });
      await this.repo.saveAttempt(attempt);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      notification.markFailed(errorMessage);
      await this.repo.saveNotification(notification);

      const attempt = NotificationAttempt.create({
        id: randomUUID(),
        notificationId: notification.getId(),
        attemptNumber: notification.getRetryCount(),
        status: 'FAILED',
        errorMessage,
        latencyMs: Date.now() - startTime,
      });
      await this.repo.saveAttempt(attempt);
    }
  }
}
