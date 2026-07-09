import { pgTable, decimal, uuid, varchar, timestamp, index } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { primaryKeyHelper } from '../../../../core/database/schema-helpers.js';
import { locations } from '../../../warehouse/infrastructure/persistence/warehouse.schema.js';
import { products } from '../../../product/infrastructure/persistence/product.schema.js';
import { users } from '../../../iam/infrastructure/persistence/iam.schema.js';

/**
 * Stock Items Table
 * Tracks physical stock quantities co-located inside warehouse bins.
 */
export const stockItems = pgTable(
  'stock_items',
  {
    ...primaryKeyHelper,
    locationId: uuid('location_id')
      .references(() => locations.id, { onDelete: 'restrict' })
      .notNull(),
    productId: uuid('product_id')
      .references(() => products.id, { onDelete: 'restrict' })
      .notNull(),
    quantity: decimal('quantity', { precision: 12, scale: 4 }).default('0.0000').notNull(),
    lotNumber: varchar('lot_number', { length: 100 }),
    serialNumber: varchar('serial_number', { length: 100 }),
    receivedDate: timestamp('received_date', { withTimezone: true }).defaultNow().notNull(),
    expiryDate: timestamp('expiry_date', { withTimezone: true }),
  },
  (table) => {
    return {
      // Speed up product check inside a bin when moving or receipting
      stockLookupIdx: index('idx_stock_lookup').on(table.productId, table.locationId),
    };
  }
);

/**
 * Inventory Ledger Table
 * Append-only transactional history capturing all stock movements.
 */
export const inventoryLedger = pgTable(
  'inventory_ledger',
  {
    ...primaryKeyHelper,
    transactionTime: timestamp('transaction_time', { withTimezone: true }).defaultNow().notNull(),
    productId: uuid('product_id')
      .references(() => products.id, { onDelete: 'restrict' })
      .notNull(),
    sourceLocationId: uuid('source_location_id').references(() => locations.id, {
      onDelete: 'restrict',
    }), // Nullable for receipts (dock)
    destinationLocationId: uuid('destination_location_id').references(() => locations.id, {
      onDelete: 'restrict',
    }), // Nullable for dispatches (outbound)
    quantity: decimal('quantity', { precision: 12, scale: 4 }).notNull(),
    adjustmentReason: varchar('adjustment_reason', { length: 150 }).notNull(), // RECEIPT, RELOCATION, ADJUSTMENT, VELOCITY
    userId: uuid('user_id').references(() => users.id, { onDelete: 'restrict' }), // User executing movement
  },
  (table) => {
    return {
      // Optimization for calculating daily velocity and audit traces
      ledgerTimeSkuIdx: index('idx_ledger_time_sku').on(table.productId, table.transactionTime),
    };
  }
);

/**
 * Relationships
 */
export const stockItemsRelations = relations(stockItems, ({ one }) => ({
  location: one(locations, {
    fields: [stockItems.locationId],
    references: [locations.id],
  }),
  product: one(products, {
    fields: [stockItems.productId],
    references: [products.id],
  }),
}));

export const inventoryLedgerRelations = relations(inventoryLedger, ({ one }) => ({
  product: one(products, {
    fields: [inventoryLedger.productId],
    references: [products.id],
  }),
  sourceLocation: one(locations, {
    fields: [inventoryLedger.sourceLocationId],
    references: [locations.id],
    relationName: 'ledger_source_location',
  }),
  destinationLocation: one(locations, {
    fields: [inventoryLedger.destinationLocationId],
    references: [locations.id],
    relationName: 'ledger_dest_location',
  }),
  user: one(users, {
    fields: [inventoryLedger.userId],
    references: [users.id],
  }),
}));
