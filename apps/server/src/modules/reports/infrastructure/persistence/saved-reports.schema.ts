import { pgTable, varchar, jsonb, uuid, timestamp } from 'drizzle-orm/pg-core';
import {
  primaryKeyHelper,
  auditTimestampsHelper,
} from '../../../../core/database/schema-helpers.js';

/**
 * Saved Reports Table
 * Persists report configurations for re-running and future scheduling.
 * Schema is deliberately forward-compatible: a cron_expression column
 * can be added in a future migration without structural changes.
 */
export const savedReports = pgTable('saved_reports', {
  ...primaryKeyHelper,
  name: varchar('name', { length: 150 }).notNull(),
  reportType: varchar('report_type', { length: 50 }).notNull(),
  filters: jsonb('filters').notNull().$type<Record<string, unknown>>(),
  createdBy: uuid('created_by'),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }),
  ...auditTimestampsHelper,
});
