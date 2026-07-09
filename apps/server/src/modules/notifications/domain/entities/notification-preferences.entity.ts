export interface ChannelPreferences {
  email: boolean;
  sms: boolean;
  push: boolean;
  webhook: boolean;
}

export interface PreferencesJson {
  Security: ChannelPreferences;
  Inventory: ChannelPreferences;
  Procurement: ChannelPreferences;
  Sales: ChannelPreferences;
  System: ChannelPreferences;
}

export const DEFAULT_PREFERENCES: PreferencesJson = {
  Security: { email: true, sms: true, push: true, webhook: true },
  Inventory: { email: true, sms: false, push: true, webhook: true },
  Procurement: { email: true, sms: false, push: true, webhook: false },
  Sales: { email: true, sms: true, push: true, webhook: true },
  System: { email: true, sms: false, push: false, webhook: true },
};

export interface NotificationPreferencesProps {
  id: string;
  userId: string;
  preferencesJson: PreferencesJson;
  webhookUrl?: string;
  updatedAt: Date;
}

export class NotificationPreferences {
  private constructor(private readonly props: NotificationPreferencesProps) {}

  public static create(userId: string, id: string): NotificationPreferences {
    return new NotificationPreferences({
      id,
      userId,
      preferencesJson: { ...DEFAULT_PREFERENCES },
      updatedAt: new Date(),
    });
  }

  public static restore(props: NotificationPreferencesProps): NotificationPreferences {
    return new NotificationPreferences(props);
  }

  public getProps(): NotificationPreferencesProps {
    return { ...this.props };
  }

  public getId(): string {
    return this.props.id;
  }

  public getUserId(): string {
    return this.props.userId;
  }

  public getPreferencesJson(): PreferencesJson {
    return this.props.preferencesJson;
  }

  public getWebhookUrl(): string | undefined {
    return this.props.webhookUrl;
  }

  public getUpdatedAt(): Date {
    return this.props.updatedAt;
  }

  public isChannelEnabled(
    category: keyof PreferencesJson,
    channel: 'EMAIL' | 'SMS' | 'PUSH' | 'WEBHOOK'
  ): boolean {
    const catPref = this.props.preferencesJson[category];
    if (!catPref) return false;

    switch (channel) {
      case 'EMAIL':
        return catPref.email;
      case 'SMS':
        return catPref.sms;
      case 'PUSH':
        return catPref.push;
      case 'WEBHOOK':
        return catPref.webhook && !!this.props.webhookUrl;
      default:
        return false;
    }
  }

  public updatePreferences(
    category: keyof PreferencesJson,
    channels: Partial<ChannelPreferences>
  ): void {
    if (!this.props.preferencesJson[category]) {
      this.props.preferencesJson[category] = {
        email: true,
        sms: false,
        push: false,
        webhook: false,
      };
    }
    this.props.preferencesJson[category] = {
      ...this.props.preferencesJson[category],
      ...channels,
    };
    this.props.updatedAt = new Date();
  }

  public updateWebhookUrl(webhookUrl?: string): void {
    this.props.webhookUrl = webhookUrl;
    this.props.updatedAt = new Date();
  }
}
