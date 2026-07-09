import { pgTable, varchar, uuid, timestamp, integer, jsonb, unique } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import {
  primaryKeyHelper,
  fullAuditHelper,
  softDeleteHelper,
} from '../../../../core/database/schema-helpers.js';

/**
 * Notification Templates Table
 * Supports drafted, published, and archived versions.
 */
export const notificationTemplates = pgTable(
  'notification_templates',
  {
    ...primaryKeyHelper,
    name: varchar('name', { length: 100 }).notNull(), // e.g. SALES_ORDER_CONFIRMED
    version: integer('version').default(1).notNull(),
    status: varchar('status', { length: 50 }).default('DRAFT').notNull(), // DRAFT, PUBLISHED, ARCHIVED
    titleTemplate: varchar('title_template', { length: 255 }).notNull(),
    contentTemplate: varchar('content_template', { length: 2000 }).notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    ...fullAuditHelper,
    ...softDeleteHelper,
  },
  (table) => ({
    nameVersionUnique: unique('name_version_unique').on(table.name, table.version),
  })
);

/**
 * Notifications Table (Outbox)
 * Stores priority, scheduling, status and retries.
 */
export const notifications = pgTable('notifications', {
  ...primaryKeyHelper,
  recipientId: varchar('recipient_id', { length: 100 }).notNull(),
  recipientContact: varchar('recipient_contact', { length: 255 }).notNull(),
  channel: varchar('channel', { length: 50 }).notNull(), // EMAIL, SMS, PUSH, WEBHOOK
  title: varchar('title', { length: 255 }).notNull(),
  content: varchar('content', { length: 4000 }).notNull(),
  priority: varchar('priority', { length: 50 }).default('NORMAL').notNull(), // LOW, NORMAL, HIGH, CRITICAL
  sendAt: timestamp('send_at', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  timezone: varchar('timezone', { length: 50 }).default('UTC').notNull(),
  status: varchar('status', { length: 50 }).default('PENDING').notNull(), // PENDING, PROCESSING, SENT, FAILED, CANCELLED
  retryCount: integer('retry_count').default(0).notNull(),
  maxRetries: integer('max_retries').default(3).notNull(),
  lastAttemptAt: timestamp('last_attempt_at', { withTimezone: true }),
  providerMessageId: varchar('provider_message_id', { length: 255 }),
  processingNode: varchar('processing_node', { length: 255 }),
  sentBy: varchar('sent_by', { length: 255 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Notification Preferences Table
 * Stores channel preferences grouped by category.
 */
export const notificationPreferences = pgTable('notification_preferences', {
  ...primaryKeyHelper,
  userId: varchar('user_id', { length: 100 }).unique().notNull(),
  preferencesJson: jsonb('preferences_json').notNull(), // Category mapped to channel toggles
  webhookUrl: varchar('webhook_url', { length: 500 }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Notification Attempts Log Table
 */
export const notificationAttempts = pgTable('notification_attempts', {
  ...primaryKeyHelper,
  notificationId: uuid('notification_id')
    .references(() => notifications.id, { onDelete: 'cascade' })
    .notNull(),
  attemptNumber: integer('attempt_number').notNull(),
  status: varchar('status', { length: 50 }).notNull(), // SENT, FAILED
  errorMessage: varchar('error_message', { length: 1000 }),
  responseCode: varchar('response_code', { length: 50 }),
  latencyMs: integer('latency_ms').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Notification Audit History Table
 */
export const notificationAuditHistory = pgTable('notification_audit_history', {
  ...primaryKeyHelper,
  actorId: varchar('actor_id', { length: 100 }),
  actionType: varchar('action_type', { length: 100 }).notNull(),
  targetType: varchar('target_type', { length: 100 }).notNull(),
  targetId: uuid('target_id').notNull(),
  beforeValue: jsonb('before_value'),
  afterValue: jsonb('after_value'),
  ipAddress: varchar('ip_address', { length: 45 }),
  userAgent: varchar('user_agent', { length: 500 }),
  requestId: varchar('request_id', { length: 255 }),
  correlationId: varchar('correlation_id', { length: 255 }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Relations
 */
export const notificationsRelations = relations(notifications, ({ many }) => ({
  attempts: many(notificationAttempts),
}));

export const notificationAttemptsRelations = relations(notificationAttempts, ({ one }) => ({
  notification: one(notifications, {
    fields: [notificationAttempts.notificationId],
    references: [notifications.id],
  }),
}));
