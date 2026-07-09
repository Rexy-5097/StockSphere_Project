import { pgTable, decimal, uuid, timestamp } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { primaryKeyHelper } from '../../../../core/database/schema-helpers.js';
import { warehouses } from '../../../warehouse/infrastructure/persistence/warehouse.schema.js';
import { products } from '../../../product/infrastructure/persistence/product.schema.js';

/**
 * Capacity Utilization Logs Table
 * Tracks space usage per warehouse over time for dashboard analytics.
 */
export const capacityUtilizationLogs = pgTable('capacity_utilization_logs', {
  ...primaryKeyHelper,
  warehouseId: uuid('warehouse_id')
    .references(() => warehouses.id, { onDelete: 'restrict' })
    .notNull(),
  utilizationPercentage: decimal('utilization_percentage', { precision: 5, scale: 2 }).notNull(), // e.g., 85.50%
  logTime: timestamp('log_time', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Stock Velocity Logs Table
 * Tracks daily transactional SKU throughput to drive analytics.
 */
export const stockVelocityLogs = pgTable('stock_velocity_logs', {
  ...primaryKeyHelper,
  productId: uuid('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  dailyThroughput: decimal('daily_throughput', { precision: 12, scale: 4 }).notNull(),
  logTime: timestamp('log_time', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Relationships
 */
export const capacityUtilizationLogsRelations = relations(capacityUtilizationLogs, ({ one }) => ({
  warehouse: one(warehouses, {
    fields: [capacityUtilizationLogs.warehouseId],
    references: [warehouses.id],
  }),
}));

export const stockVelocityLogsRelations = relations(stockVelocityLogs, ({ one }) => ({
  product: one(products, {
    fields: [stockVelocityLogs.productId],
    references: [products.id],
  }),
}));
