import { Notification } from '../../domain/entities/notification.entity.js';
import { NotificationTemplate } from '../../domain/entities/notification-template.entity.js';
import {
  NotificationPreferences,
  PreferencesJson,
} from '../../domain/entities/notification-preferences.entity.js';
import { NotificationAttempt } from '../../domain/entities/notification-attempt.entity.js';

export interface NotificationRow {
  id: string;
  recipientId: string;
  recipientContact: string;
  channel: string;
  title: string;
  content: string;
  priority: string;
  sendAt: Date;
  expiresAt: Date | null;
  timezone: string;
  status: string;
  retryCount: number;
  maxRetries: number;
  lastAttemptAt: Date | null;
  providerMessageId: string | null;
  processingNode: string | null;
  sentBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NotificationTemplateRow {
  id: string;
  name: string;
  version: number;
  status: string;
  titleTemplate: string;
  contentTemplate: string;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NotificationPreferencesRow {
  id: string;
  userId: string;
  preferencesJson: unknown;
  webhookUrl: string | null;
  updatedAt: Date;
}

export interface NotificationAttemptRow {
  id: string;
  notificationId: string;
  attemptNumber: number;
  status: string;
  errorMessage: string | null;
  responseCode: string | null;
  latencyMs: number;
  createdAt: Date;
}

export class NotificationMapper {
  public static toDomainNotification(row: NotificationRow): Notification {
    return Notification.restore({
      id: row.id,
      recipientId: row.recipientId,
      recipientContact: row.recipientContact,
      channel: row.channel as 'EMAIL' | 'SMS' | 'PUSH' | 'WEBHOOK',
      title: row.title,
      content: row.content,
      priority: row.priority as 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL',
      sendAt: row.sendAt,
      expiresAt: row.expiresAt || undefined,
      timezone: row.timezone,
      status: row.status as 'PENDING' | 'PROCESSING' | 'SENT' | 'FAILED' | 'CANCELLED',
      retryCount: row.retryCount,
      maxRetries: row.maxRetries,
      lastAttemptAt: row.lastAttemptAt || undefined,
      providerMessageId: row.providerMessageId || undefined,
      processingNode: row.processingNode || undefined,
      sentBy: row.sentBy || undefined,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  public static toDomainTemplate(row: NotificationTemplateRow): NotificationTemplate {
    return NotificationTemplate.restore({
      id: row.id,
      name: row.name,
      version: row.version,
      status: row.status as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
      titleTemplate: row.titleTemplate,
      contentTemplate: row.contentTemplate,
      publishedAt: row.publishedAt || undefined,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  public static toDomainPreferences(row: NotificationPreferencesRow): NotificationPreferences {
    return NotificationPreferences.restore({
      id: row.id,
      userId: row.userId,
      preferencesJson: row.preferencesJson as PreferencesJson,
      webhookUrl: row.webhookUrl || undefined,
      updatedAt: row.updatedAt,
    });
  }

  public static toDomainAttempt(row: NotificationAttemptRow): NotificationAttempt {
    return NotificationAttempt.restore({
      id: row.id,
      notificationId: row.notificationId,
      attemptNumber: row.attemptNumber,
      status: row.status as 'SENT' | 'FAILED',
      errorMessage: row.errorMessage || undefined,
      responseCode: row.responseCode || undefined,
      latencyMs: row.latencyMs,
      createdAt: row.createdAt,
    });
  }
}
