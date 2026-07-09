import { timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Common Primary Key Helper
 * Generates an immutable UUID v4 primary key.
 */
export const primaryKeyHelper = {
  id: uuid('id').primaryKey().defaultRandom().notNull(),
};

/**
 * Common Audit Columns Helper
 * Generates timestamps for creation and updates.
 */
export const auditTimestampsHelper = {
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

/**
 * Soft Delete Helper
 * Adds a nullable deleted_at timestamp.
 */
export const softDeleteHelper = {
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
};

/**
 * Complete Audit Profile Helper
 * Combines timestamps and modifier tracking IDs (UUIDs).
 */
export const fullAuditHelper = {
  ...auditTimestampsHelper,
  createdBy: uuid('created_by'),
  updatedBy: uuid('updated_by'),
};
