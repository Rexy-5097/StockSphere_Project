import { eq, and, sql, asc } from 'drizzle-orm';
import { INotificationRepository } from '../../domain/repositories/notification.repository.interface.js';
import { Notification } from '../../domain/entities/notification.entity.js';
import { NotificationTemplate } from '../../domain/entities/notification-template.entity.js';
import { NotificationPreferences } from '../../domain/entities/notification-preferences.entity.js';
import { NotificationAttempt } from '../../domain/entities/notification-attempt.entity.js';
import { db } from '../../../../core/database/db.js';
import { getClient } from '../../../../core/database/transaction-context.js';
import { MeasurePerformance } from '../../../../core/http/metrics.js';
import { mapDatabaseException } from '../../../../core/database/database-exception.mapper.js';
import {
  notifications,
  notificationTemplates,
  notificationPreferences,
  notificationAttempts,
  notificationAuditHistory,
} from './notification.schema.js';
import {
  NotificationMapper,
  NotificationRow,
  NotificationTemplateRow,
  NotificationPreferencesRow,
  NotificationAttemptRow,
} from './notification.mapper.js';

export class NotificationRepositoryAdapter implements INotificationRepository {
  // Templates
  @MeasurePerformance()
  public async saveTemplate(template: NotificationTemplate): Promise<void> {
    try {
      const client = getClient(db);
      const props = template.getProps();
      await client
        .insert(notificationTemplates)
        .values({
          id: props.id,
          name: props.name,
          version: props.version,
          status: props.status,
          titleTemplate: props.titleTemplate,
          contentTemplate: props.contentTemplate,
          publishedAt: props.publishedAt || null,
          createdAt: props.createdAt,
          updatedAt: props.updatedAt,
        })
        .onConflictDoUpdate({
          target: [notificationTemplates.name, notificationTemplates.version],
          set: {
            status: props.status,
            titleTemplate: props.titleTemplate,
            contentTemplate: props.contentTemplate,
            publishedAt: props.publishedAt || null,
            updatedAt: new Date(),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findTemplateById(id: string): Promise<NotificationTemplate | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(notificationTemplates)
        .where(
          and(eq(notificationTemplates.id, id), sql`${notificationTemplates.deletedAt} IS NULL`)
        );
      if (!row) return null;
      return NotificationMapper.toDomainTemplate(row as NotificationTemplateRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  @MeasurePerformance()
  public async findTemplateByNameAndVersion(
    name: string,
    version: number
  ): Promise<NotificationTemplate | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(notificationTemplates)
        .where(
          and(
            eq(notificationTemplates.name, name),
            eq(notificationTemplates.version, version),
            sql`${notificationTemplates.deletedAt} IS NULL`
          )
        );
      if (!row) return null;
      return NotificationMapper.toDomainTemplate(row as NotificationTemplateRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  @MeasurePerformance()
  public async findPublishedTemplateByName(name: string): Promise<NotificationTemplate | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(notificationTemplates)
        .where(
          and(
            eq(notificationTemplates.name, name),
            eq(notificationTemplates.status, 'PUBLISHED'),
            sql`${notificationTemplates.deletedAt} IS NULL`
          )
        );
      if (!row) return null;
      return NotificationMapper.toDomainTemplate(row as NotificationTemplateRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  @MeasurePerformance()
  public async listTemplates(): Promise<NotificationTemplate[]> {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(notificationTemplates)
        .where(sql`${notificationTemplates.deletedAt} IS NULL`);
      return rows.map((r) => NotificationMapper.toDomainTemplate(r as NotificationTemplateRow));
    } catch (error) {
      mapDatabaseException(error);
      return [];
    }
  }

  @MeasurePerformance()
  public async listTemplateVersions(name: string): Promise<NotificationTemplate[]> {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(notificationTemplates)
        .where(
          and(eq(notificationTemplates.name, name), sql`${notificationTemplates.deletedAt} IS NULL`)
        )
        .orderBy(asc(notificationTemplates.version));
      return rows.map((r) => NotificationMapper.toDomainTemplate(r as NotificationTemplateRow));
    } catch (error) {
      mapDatabaseException(error);
      return [];
    }
  }

  // Preferences
  @MeasurePerformance()
  public async savePreferences(prefs: NotificationPreferences): Promise<void> {
    try {
      const client = getClient(db);
      const props = prefs.getProps();
      await client
        .insert(notificationPreferences)
        .values({
          id: props.id,
          userId: props.userId,
          preferencesJson: props.preferencesJson,
          webhookUrl: props.webhookUrl || null,
          updatedAt: props.updatedAt,
        })
        .onConflictDoUpdate({
          target: notificationPreferences.userId,
          set: {
            preferencesJson: props.preferencesJson,
            webhookUrl: props.webhookUrl || null,
            updatedAt: new Date(),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findPreferencesByUserId(userId: string): Promise<NotificationPreferences | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(notificationPreferences)
        .where(eq(notificationPreferences.userId, userId));
      if (!row) return null;
      return NotificationMapper.toDomainPreferences(row as NotificationPreferencesRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  // Notifications
  @MeasurePerformance()
  public async saveNotification(notification: Notification): Promise<void> {
    try {
      const client = getClient(db);
      const props = notification.getProps();
      await client
        .insert(notifications)
        .values({
          id: props.id,
          recipientId: props.recipientId,
          recipientContact: props.recipientContact,
          channel: props.channel,
          title: props.title,
          content: props.content,
          priority: props.priority,
          sendAt: props.sendAt,
          expiresAt: props.expiresAt || null,
          timezone: props.timezone,
          status: props.status,
          retryCount: props.retryCount,
          maxRetries: props.maxRetries,
          lastAttemptAt: props.lastAttemptAt || null,
          providerMessageId: props.providerMessageId || null,
          processingNode: props.processingNode || null,
          sentBy: props.sentBy || null,
          createdAt: props.createdAt,
          updatedAt: props.updatedAt,
        })
        .onConflictDoUpdate({
          target: notifications.id,
          set: {
            status: props.status,
            retryCount: props.retryCount,
            lastAttemptAt: props.lastAttemptAt || null,
            sendAt: props.sendAt,
            providerMessageId: props.providerMessageId || null,
            processingNode: props.processingNode || null,
            sentBy: props.sentBy || null,
            updatedAt: new Date(),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findNotificationById(id: string): Promise<Notification | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(notifications).where(eq(notifications.id, id));
      if (!row) return null;
      return NotificationMapper.toDomainNotification(row as NotificationRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  @MeasurePerformance()
  public async findNotificationByIdWithLock(id: string): Promise<Notification | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(notifications)
        .where(eq(notifications.id, id))
        .for('update');
      if (!row) return null;
      return NotificationMapper.toDomainNotification(row as NotificationRow);
    } catch (error) {
      mapDatabaseException(error);
      return null;
    }
  }

  @MeasurePerformance()
  public async listNotifications(params: {
    recipientId?: string;
    status?: string;
  }): Promise<Notification[]> {
    try {
      const client = getClient(db);
      let query = client.select().from(notifications).$dynamic();
      const conditions = [];

      if (params.recipientId) {
        conditions.push(eq(notifications.recipientId, params.recipientId));
      }
      if (params.status) {
        conditions.push(eq(notifications.status, params.status));
      }

      if (conditions.length > 0) {
        query = query.where(and(...conditions));
      }

      const rows = await query;
      return rows.map((r) => NotificationMapper.toDomainNotification(r as NotificationRow));
    } catch (error) {
      mapDatabaseException(error);
      return [];
    }
  }

  @MeasurePerformance()
  public async listPendingNotificationsForProcessing(limit: number): Promise<Notification[]> {
    try {
      const client = getClient(db);
      // Fetch notifications that are PENDING and sendAt <= now, ordering by priority (CRITICAL/HIGH first)
      const rows = await client
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.status, 'PENDING'),
            sql`${notifications.sendAt} <= NOW()`,
            sql`${notifications.expiresAt} IS NULL OR ${notifications.expiresAt} >= NOW()`
          )
        )
        .orderBy(
          // Ordering trick: CRITICAL=1, HIGH=2, NORMAL=3, LOW=4
          sql`CASE ${notifications.priority}
            WHEN 'CRITICAL' THEN 1
            WHEN 'HIGH' THEN 2
            WHEN 'NORMAL' THEN 3
            WHEN 'LOW' THEN 4
            ELSE 5
          END`,
          asc(notifications.sendAt)
        )
        .limit(limit);

      return rows.map((r) => NotificationMapper.toDomainNotification(r as NotificationRow));
    } catch (error) {
      mapDatabaseException(error);
      return [];
    }
  }

  // Attempts
  @MeasurePerformance()
  public async saveAttempt(attempt: NotificationAttempt): Promise<void> {
    try {
      const client = getClient(db);
      const props = attempt.getProps();
      await client.insert(notificationAttempts).values({
        id: props.id,
        notificationId: props.notificationId,
        attemptNumber: props.attemptNumber,
        status: props.status,
        errorMessage: props.errorMessage || null,
        responseCode: props.responseCode || null,
        latencyMs: props.latencyMs,
        createdAt: props.createdAt,
      });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async listAttemptsByNotificationId(
    notificationId: string
  ): Promise<NotificationAttempt[]> {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(notificationAttempts)
        .where(eq(notificationAttempts.notificationId, notificationId))
        .orderBy(asc(notificationAttempts.createdAt));
      return rows.map((r) => NotificationMapper.toDomainAttempt(r as NotificationAttemptRow));
    } catch (error) {
      mapDatabaseException(error);
      return [];
    }
  }

  // Audit
  @MeasurePerformance()
  public async saveAuditHistory(log: Record<string, unknown>): Promise<void> {
    try {
      const client = getClient(db);
      await client.insert(notificationAuditHistory).values({
        id: log.id as string,
        actorId: (log.actorId as string) || null,
        actionType: log.actionType as string,
        targetType: log.targetType as string,
        targetId: log.targetId as string,
        beforeValue: log.beforeValue || null,
        afterValue: log.afterValue || null,
        ipAddress: (log.ipAddress as string) || null,
        userAgent: (log.userAgent as string) || null,
        requestId: (log.requestId as string) || null,
        correlationId: (log.correlationId as string) || null,
        createdAt: new Date(),
      });
    } catch (error) {
      mapDatabaseException(error);
    }
  }
}
