import { Notification } from '../entities/notification.entity.js';
import { NotificationTemplate } from '../entities/notification-template.entity.js';
import { NotificationPreferences } from '../entities/notification-preferences.entity.js';
import { NotificationAttempt } from '../entities/notification-attempt.entity.js';

export interface INotificationRepository {
  // Templates
  saveTemplate(template: NotificationTemplate): Promise<void>;
  findTemplateById(id: string): Promise<NotificationTemplate | null>;
  findTemplateByNameAndVersion(name: string, version: number): Promise<NotificationTemplate | null>;
  findPublishedTemplateByName(name: string): Promise<NotificationTemplate | null>;
  listTemplates(): Promise<NotificationTemplate[]>;
  listTemplateVersions(name: string): Promise<NotificationTemplate[]>;

  // Preferences
  savePreferences(preferences: NotificationPreferences): Promise<void>;
  findPreferencesByUserId(userId: string): Promise<NotificationPreferences | null>;

  // Notifications
  saveNotification(notification: Notification): Promise<void>;
  findNotificationById(id: string): Promise<Notification | null>;
  findNotificationByIdWithLock(id: string): Promise<Notification | null>;
  listNotifications(params: { recipientId?: string; status?: string }): Promise<Notification[]>;
  listPendingNotificationsForProcessing(limit: number): Promise<Notification[]>;

  // Attempts
  saveAttempt(attempt: NotificationAttempt): Promise<void>;
  listAttemptsByNotificationId(notificationId: string): Promise<NotificationAttempt[]>;

  // Audit
  saveAuditHistory(log: Record<string, unknown>): Promise<void>;
}
