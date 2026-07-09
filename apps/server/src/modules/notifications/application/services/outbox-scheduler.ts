import { pino } from 'pino';
import { OutboxProcessor } from './outbox-processor.service.js';
import { NotificationRepositoryAdapter } from '../../infrastructure/persistence/notification.repository.adapter.js';
import { EmailProvider } from '../../infrastructure/providers/email.provider.js';
import { SmsProvider } from '../../infrastructure/providers/sms.provider.js';
import { PushProvider } from '../../infrastructure/providers/push.provider.js';
import { WebhookProvider } from '../../infrastructure/providers/webhook.provider.js';

const logger = pino({ name: 'notification-scheduler' });

export class OutboxScheduler {
  private readonly outboxProcessor: OutboxProcessor;
  private timer: NodeJS.Timeout | null = null;
  private isProcessing = false;
  private isRunning = false;
  private readonly pollIntervalMs = 5000; // Poll every 5 seconds
  private readonly batchSize = 10;

  constructor() {
    const repo = new NotificationRepositoryAdapter();
    const emailProvider = new EmailProvider();
    const smsProvider = new SmsProvider();
    const pushProvider = new PushProvider();
    const webhookProvider = new WebhookProvider();

    this.outboxProcessor = new OutboxProcessor(
      repo,
      emailProvider,
      smsProvider,
      pushProvider,
      webhookProvider,
      'scheduler-node'
    );
  }

  public start(): void {
    if (this.isRunning) {
      logger.warn('Scheduler is already running');
      return;
    }

    this.isRunning = true;
    logger.info('Notification outbox scheduler started');
    this.scheduleNext();
  }

  private scheduleNext(): void {
    if (!this.isRunning) return;

    this.timer = setTimeout(async () => {
      await this.runTick();
      this.scheduleNext();
    }, this.pollIntervalMs);
  }

  private async runTick(): Promise<void> {
    if (this.isProcessing) {
      logger.debug('Previous polling tick still active. Skipping overlapping execution.');
      return;
    }

    this.isProcessing = true;
    try {
      logger.debug('Polling notification outbox...');
      await this.outboxProcessor.processNext(this.batchSize);
    } catch (err) {
      logger.error({ err }, 'Error occurred during outbox processing tick. Recovering...');
    } finally {
      this.isProcessing = false;
    }
  }

  public async stop(): Promise<void> {
    if (!this.isRunning) return;

    this.isRunning = false;
    logger.info('Shutting down notification outbox scheduler gracefully...');

    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    // Wait for active execution to finish, timeout after 5 seconds
    const start = Date.now();
    while (this.isProcessing && Date.now() - start < 5000) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    if (this.isProcessing) {
      logger.warn('Scheduler stopped before current processing batch completed.');
    } else {
      logger.info('Scheduler shutdown complete.');
    }
  }
}
