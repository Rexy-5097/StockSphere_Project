import { INotificationRepository } from '../../domain/repositories/notification.repository.interface.js';
import {
  NotificationPreferences,
  PreferencesJson,
  ChannelPreferences,
} from '../../domain/entities/notification-preferences.entity.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';

export class PreferencesUseCases {
  constructor(
    private readonly repo: INotificationRepository,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async getOrCreatePreferences(userId: string): Promise<NotificationPreferences> {
    const existing = await this.repo.findPreferencesByUserId(userId);
    if (existing) return existing;
    return this.txManager.execute(async () => {
      const prefs = NotificationPreferences.create(userId, this.uuidGenerator.generate());
      await this.repo.savePreferences(prefs);
      return prefs;
    });
  }

  public async updatePreferences(
    userId: string,
    params: {
      category: keyof PreferencesJson;
      channels: Partial<ChannelPreferences>;
      webhookUrl?: string;
    }
  ): Promise<NotificationPreferences> {
    return this.txManager.execute(async () => {
      let prefs = await this.repo.findPreferencesByUserId(userId);
      if (!prefs) {
        prefs = NotificationPreferences.create(userId, this.uuidGenerator.generate());
      }
      prefs.updatePreferences(params.category, params.channels);
      if (params.webhookUrl !== undefined) {
        prefs.updateWebhookUrl(params.webhookUrl);
      }
      await this.repo.savePreferences(prefs);
      return prefs;
    });
  }
}
