import {
  pgTable,
  varchar,
  decimal,
  uuid,
  timestamp,
  index,
  integer,
  jsonb,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import {
  primaryKeyHelper,
  fullAuditHelper,
  softDeleteHelper,
} from '../../../../core/database/schema-helpers.js';
import { products } from '../../../product/infrastructure/persistence/product.schema.js';
import { users } from '../../../iam/infrastructure/persistence/iam.schema.js';
import {
  warehouses,
  locations,
} from '../../../warehouse/infrastructure/persistence/warehouse.schema.js';

/**
 * Suppliers Table
 * Master record of external product suppliers with enterprise properties.
 */
export const suppliers = pgTable('suppliers', {
  ...primaryKeyHelper,
  supplierCode: varchar('supplier_code', { length: 50 }).unique().notNull(),
  legalName: varchar('legal_name', { length: 150 }).notNull(),
  displayName: varchar('display_name', { length: 150 }),
  taxNumber: varchar('tax_number', { length: 50 }),
  email: varchar('email', { length: 150 }),
  phone: varchar('phone', { length: 50 }),
  website: varchar('website', { length: 150 }),
  currency: varchar('currency', { length: 10 }).default('USD').notNull(),
  paymentTerms: varchar('payment_terms', { length: 100 }),
  leadTimeDays: integer('lead_time_days').default(7).notNull(),
  rating: decimal('rating', { precision: 3, scale: 2 }).default('5.00'),
  status: varchar('status', { length: 50 }).default('ACTIVE').notNull(), // ACTIVE, INACTIVE
  contacts: jsonb('contacts'), // JSON array: { name, email, phone, role }[]
  addresses: jsonb('addresses'), // JSON array: { type, street, city, state, zip, country }[]
  contactInfo: varchar('contact_info', { length: 255 }), // Backwards compatibility field
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Purchase Orders Table
 * Documents purchasing requests sent to suppliers.
 */
export const purchaseOrders = pgTable('purchase_orders', {
  ...primaryKeyHelper,
  supplierId: uuid('supplier_id')
    .references(() => suppliers.id, { onDelete: 'restrict' })
    .notNull(),
  poNumber: varchar('po_number', { length: 100 }).unique().notNull(),
  status: varchar('status', { length: 50 }).default('DRAFT').notNull(), // DRAFT, SUBMITTED, APPROVED, REJECTED, PARTIALLY_RECEIVED, COMPLETED, CLOSED, CANCELLED, ON_HOLD, EXPIRED
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Purchase Order Lines Table
 * Granular line items within a Purchase Order with unit costs, tax rates, and discounts.
 */
export const purchaseOrderLines = pgTable(
  'purchase_order_lines',
  {
    ...primaryKeyHelper,
    purchaseOrderId: uuid('purchase_order_id')
      .references(() => purchaseOrders.id, { onDelete: 'cascade' })
      .notNull(),
    productId: uuid('product_id')
      .references(() => products.id, { onDelete: 'restrict' })
      .notNull(),
    quantityOrdered: decimal('quantity_ordered', { precision: 12, scale: 4 }).notNull(),
    quantityReceived: decimal('quantity_received', { precision: 12, scale: 4 })
      .default('0.0000')
      .notNull(),
    unitCost: decimal('unit_cost', { precision: 12, scale: 2 }).notNull(),
    unitPrice: decimal('unit_price', { precision: 12, scale: 2 }).notNull(), // Maintain alignment with unitCost
    receivedCost: decimal('received_cost', { precision: 12, scale: 2 }).default('0.00'),
    taxRate: decimal('tax_rate', { precision: 5, scale: 4 }).default('0.0000').notNull(),
    discount: decimal('discount', { precision: 12, scale: 2 }).default('0.00').notNull(),
    uom: varchar('uom', { length: 50 }).default('PCS').notNull(),
    currency: varchar('currency', { length: 10 }).default('USD').notNull(),
    supplierSku: varchar('supplier_sku', { length: 100 }),
    manufacturerSku: varchar('manufacturer_sku', { length: 100 }),
    expectedDelivery: timestamp('expected_delivery', { withTimezone: true }),
    remarks: varchar('remarks', { length: 255 }),
  },
  (table) => {
    return {
      poLinesLookupIdx: index('idx_po_lines_lookup').on(table.purchaseOrderId, table.productId),
    };
  }
);

/**
 * Goods Receipts Table
 * Captures check-in actions matching Purchase Orders at a specific warehouse.
 */
export const goodsReceipts = pgTable('goods_receipts', {
  ...primaryKeyHelper,
  purchaseOrderId: uuid('purchase_order_id')
    .references(() => purchaseOrders.id, { onDelete: 'restrict' })
    .notNull(),
  warehouseId: uuid('warehouse_id')
    .references(() => warehouses.id, { onDelete: 'restrict' })
    .notNull(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'restrict' })
    .notNull(), // Picker/operator executing check-in
  receiptNumber: varchar('receipt_number', { length: 100 }).unique().notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Goods Receipt Lines Table
 * Itemizes quantities check-in for specific purchase order lines into locations.
 */
export const goodsReceiptLines = pgTable('goods_receipt_lines', {
  ...primaryKeyHelper,
  goodsReceiptId: uuid('goods_receipt_id')
    .references(() => goodsReceipts.id, { onDelete: 'cascade' })
    .notNull(),
  purchaseOrderLineId: uuid('purchase_order_line_id')
    .references(() => purchaseOrderLines.id, { onDelete: 'restrict' })
    .notNull(),
  quantityReceived: decimal('quantity_received', { precision: 12, scale: 4 }).notNull(),
  locationId: uuid('location_id')
    .references(() => locations.id, { onDelete: 'restrict' })
    .notNull(),
  lotNumber: varchar('lot_number', { length: 100 }),
  serialNumber: varchar('serial_number', { length: 100 }),
  receivedCondition: varchar('received_condition', { length: 50 }).default('GOOD').notNull(), // GOOD, DAMAGED, QUARANTINE, RETURNED
});

/**
 * Purchase Order History / Audit Trail Table
 */
export const purchaseOrderHistory = pgTable('purchase_order_history', {
  ...primaryKeyHelper,
  purchaseOrderId: uuid('purchase_order_id')
    .references(() => purchaseOrders.id, { onDelete: 'cascade' })
    .notNull(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'restrict' })
    .notNull(),
  fromStatus: varchar('from_status', { length: 50 }),
  toStatus: varchar('to_status', { length: 50 }).notNull(),
  remarks: varchar('remarks', { length: 255 }),
  actionTime: timestamp('action_time', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Relationships mapping
 */
export const suppliersRelations = relations(suppliers, ({ many }) => ({
  purchaseOrders: many(purchaseOrders),
}));

export const purchaseOrdersRelations = relations(purchaseOrders, ({ one, many }) => ({
  supplier: one(suppliers, {
    fields: [purchaseOrders.supplierId],
    references: [suppliers.id],
  }),
  lines: many(purchaseOrderLines),
  receipts: many(goodsReceipts),
  history: many(purchaseOrderHistory),
}));

export const purchaseOrderLinesRelations = relations(purchaseOrderLines, ({ one, many }) => ({
  purchaseOrder: one(purchaseOrders, {
    fields: [purchaseOrderLines.purchaseOrderId],
    references: [purchaseOrders.id],
  }),
  product: one(products, {
    fields: [purchaseOrderLines.productId],
    references: [products.id],
  }),
  receiptLines: many(goodsReceiptLines),
}));

export const goodsReceiptsRelations = relations(goodsReceipts, ({ one, many }) => ({
  purchaseOrder: one(purchaseOrders, {
    fields: [goodsReceipts.purchaseOrderId],
    references: [purchaseOrders.id],
  }),
  warehouse: one(warehouses, {
    fields: [goodsReceipts.warehouseId],
    references: [warehouses.id],
  }),
  user: one(users, {
    fields: [goodsReceipts.userId],
    references: [users.id],
  }),
  lines: many(goodsReceiptLines),
}));

export const goodsReceiptLinesRelations = relations(goodsReceiptLines, ({ one }) => ({
  goodsReceipt: one(goodsReceipts, {
    fields: [goodsReceiptLines.goodsReceiptId],
    references: [goodsReceipts.id],
  }),
  purchaseOrderLine: one(purchaseOrderLines, {
    fields: [goodsReceiptLines.purchaseOrderLineId],
    references: [purchaseOrderLines.id],
  }),
  location: one(locations, {
    fields: [goodsReceiptLines.locationId],
    references: [locations.id],
  }),
}));

export const purchaseOrderHistoryRelations = relations(purchaseOrderHistory, ({ one }) => ({
  purchaseOrder: one(purchaseOrders, {
    fields: [purchaseOrderHistory.purchaseOrderId],
    references: [purchaseOrders.id],
  }),
  user: one(users, {
    fields: [purchaseOrderHistory.userId],
    references: [users.id],
  }),
}));
