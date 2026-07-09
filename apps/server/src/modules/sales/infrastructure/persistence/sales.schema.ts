import { pgTable, decimal, uuid, varchar, timestamp, jsonb } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import {
  primaryKeyHelper,
  fullAuditHelper,
  softDeleteHelper,
} from '../../../../core/database/schema-helpers.js';
import { products } from '../../../product/infrastructure/persistence/product.schema.js';
import { warehouses } from '../../../warehouse/infrastructure/persistence/warehouse.schema.js';
import {
  shipments,
  stockReservations,
  pickLists,
} from '../../../fulfillment/infrastructure/persistence/fulfillment.schema.js';
import { users } from '../../../iam/infrastructure/persistence/iam.schema.js';

/**
 * Customers Table
 */
export const customers = pgTable('customers', {
  ...primaryKeyHelper,
  customerCode: varchar('customer_code', { length: 50 }).unique().notNull(),
  legalName: varchar('legal_name', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  email: varchar('email', { length: 150 }).notNull(),
  phone: varchar('phone', { length: 50 }),
  billingAddress: jsonb('billing_address').notNull(),
  shippingAddresses: jsonb('shipping_addresses').notNull(), // JSON array
  taxNumber: varchar('tax_number', { length: 100 }),
  creditLimit: decimal('credit_limit', { precision: 12, scale: 2 }).default('0.00').notNull(),
  paymentTerms: varchar('payment_terms', { length: 100 }),
  status: varchar('status', { length: 50 }).default('ACTIVE').notNull(), // ACTIVE, INACTIVE
  contacts: jsonb('contacts').notNull(), // JSON array
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Sales Orders Table
 */
export const salesOrders = pgTable('sales_orders', {
  ...primaryKeyHelper,
  orderNumber: varchar('order_number', { length: 100 }).unique().notNull(),
  customerId: uuid('customer_id')
    .references(() => customers.id, { onDelete: 'restrict' })
    .notNull(),
  priority: varchar('priority', { length: 50 }).default('MEDIUM').notNull(), // LOW, MEDIUM, HIGH, CRITICAL
  orderSource: varchar('order_source', { length: 100 }).default('MANUAL').notNull(),
  requestedShipDate: timestamp('requested_ship_date', { withTimezone: true }),
  promisedShipDate: timestamp('promised_ship_date', { withTimezone: true }),
  shippingMethod: varchar('shipping_method', { length: 100 }),
  paymentStatus: varchar('payment_status', { length: 50 }).default('UNPAID').notNull(), // UNPAID, PARTIALLY_PAID, PAID
  paymentMethod: varchar('payment_method', { length: 100 }),
  currency: varchar('currency', { length: 10 }).default('USD').notNull(),
  paidAmount: decimal('paid_amount', { precision: 12, scale: 2 }).default('0.00').notNull(),
  remainingAmount: decimal('remaining_amount', { precision: 12, scale: 2 })
    .default('0.00')
    .notNull(),
  paymentReference: varchar('payment_reference', { length: 150 }),
  totalAmount: decimal('total_amount', { precision: 12, scale: 2 }).default('0.00').notNull(),
  notes: varchar('notes', { length: 255 }),
  status: varchar('status', { length: 50 }).default('DRAFT').notNull(),
  shipmentId: uuid('shipment_id').references(() => shipments.id, { onDelete: 'set null' }),
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Sales Order Lines Table
 */
export const salesOrderLines = pgTable('sales_order_lines', {
  ...primaryKeyHelper,
  salesOrderId: uuid('sales_order_id')
    .references(() => salesOrders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: uuid('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  orderedQuantity: decimal('ordered_quantity', { precision: 12, scale: 4 }).notNull(),
  allocatedQuantity: decimal('allocated_quantity', { precision: 12, scale: 4 })
    .default('0.0000')
    .notNull(),
  pickedQuantity: decimal('picked_quantity', { precision: 12, scale: 4 })
    .default('0.0000')
    .notNull(),
  packedQuantity: decimal('packed_quantity', { precision: 12, scale: 4 })
    .default('0.0000')
    .notNull(),
  shippedQuantity: decimal('shipped_quantity', { precision: 12, scale: 4 })
    .default('0.0000')
    .notNull(),
  returnedQuantity: decimal('returned_quantity', { precision: 12, scale: 4 })
    .default('0.0000')
    .notNull(),
  unitPrice: decimal('unit_price', { precision: 12, scale: 2 }).notNull(),
  discount: decimal('discount', { precision: 5, scale: 2 }).default('0.00').notNull(),
  tax: decimal('tax', { precision: 5, scale: 2 }).default('0.00').notNull(),
});

/**
 * Order Allocations Table
 */
export const orderAllocations = pgTable('order_allocations', {
  ...primaryKeyHelper,
  salesOrderId: uuid('sales_order_id')
    .references(() => salesOrders.id, { onDelete: 'cascade' })
    .notNull(),
  salesOrderLineId: uuid('sales_order_line_id')
    .references(() => salesOrderLines.id, { onDelete: 'cascade' })
    .notNull(),
  warehouseId: uuid('warehouse_id')
    .references(() => warehouses.id, { onDelete: 'restrict' })
    .notNull(),
  reservationId: uuid('reservation_id')
    .references(() => stockReservations.id, { onDelete: 'restrict' })
    .notNull(),
  pickListId: uuid('pick_list_id').references(() => pickLists.id, { onDelete: 'set null' }),
  allocatedQuantity: decimal('allocated_quantity', { precision: 12, scale: 4 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Sales Order Status History log
 */
export const salesOrderHistory = pgTable('sales_order_history', {
  ...primaryKeyHelper,
  salesOrderId: uuid('sales_order_id')
    .references(() => salesOrders.id, { onDelete: 'cascade' })
    .notNull(),
  status: varchar('status', { length: 50 }).notNull(),
  changedBy: uuid('changed_by')
    .references(() => users.id, { onDelete: 'restrict' })
    .notNull(),
  changedAt: timestamp('changed_at', { withTimezone: true }).defaultNow().notNull(),
  notes: varchar('notes', { length: 255 }),
});

/**
 * Return Requests Table
 */
export const returnRequests = pgTable('return_requests', {
  ...primaryKeyHelper,
  salesOrderId: uuid('sales_order_id')
    .references(() => salesOrders.id, { onDelete: 'restrict' })
    .notNull(),
  returnNumber: varchar('return_number', { length: 100 }).unique().notNull(),
  status: varchar('status', { length: 50 }).default('REQUESTED').notNull(), // REQUESTED, INSPECTED, COMPLETED, CANCELLED
  requestedAt: timestamp('requested_at', { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Return Lines Table
 */
export const returnLines = pgTable('return_lines', {
  ...primaryKeyHelper,
  returnRequestId: uuid('return_request_id')
    .references(() => returnRequests.id, { onDelete: 'cascade' })
    .notNull(),
  productId: uuid('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  quantity: decimal('quantity', { precision: 12, scale: 4 }).notNull(),
  reason: varchar('reason', { length: 150 }).notNull(),
  inspectionResult: varchar('inspection_result', { length: 100 }), // GOOD, DAMAGED, QUARANTINE
  disposition: varchar('disposition', { length: 100 }), // RESTOCK, SCRAP, RETURN_TO_SUPPLIER
  refundStatus: varchar('refund_status', { length: 50 }).default('PENDING').notNull(), // PENDING, APPROVED, REJECTED
});

/**
 * Relationships
 */
export const customersRelations = relations(customers, ({ many }) => ({
  orders: many(salesOrders),
}));

export const salesOrdersRelations = relations(salesOrders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [salesOrders.customerId],
    references: [customers.id],
  }),
  lines: many(salesOrderLines),
  history: many(salesOrderHistory),
  shipment: one(shipments, {
    fields: [salesOrders.shipmentId],
    references: [shipments.id],
  }),
}));

export const salesOrderLinesRelations = relations(salesOrderLines, ({ one, many }) => ({
  salesOrder: one(salesOrders, {
    fields: [salesOrderLines.salesOrderId],
    references: [salesOrders.id],
  }),
  product: one(products, {
    fields: [salesOrderLines.productId],
    references: [products.id],
  }),
  allocations: many(orderAllocations),
}));

export const orderAllocationsRelations = relations(orderAllocations, ({ one }) => ({
  salesOrder: one(salesOrders, {
    fields: [orderAllocations.salesOrderId],
    references: [salesOrders.id],
  }),
  line: one(salesOrderLines, {
    fields: [orderAllocations.salesOrderLineId],
    references: [salesOrderLines.id],
  }),
  warehouse: one(warehouses, {
    fields: [orderAllocations.warehouseId],
    references: [warehouses.id],
  }),
  reservation: one(stockReservations, {
    fields: [orderAllocations.reservationId],
    references: [stockReservations.id],
  }),
  pickList: one(pickLists, {
    fields: [orderAllocations.pickListId],
    references: [pickLists.id],
  }),
}));

export const salesOrderHistoryRelations = relations(salesOrderHistory, ({ one }) => ({
  salesOrder: one(salesOrders, {
    fields: [salesOrderHistory.salesOrderId],
    references: [salesOrders.id],
  }),
  user: one(users, {
    fields: [salesOrderHistory.changedBy],
    references: [users.id],
  }),
}));

export const returnRequestsRelations = relations(returnRequests, ({ one, many }) => ({
  salesOrder: one(salesOrders, {
    fields: [returnRequests.salesOrderId],
    references: [salesOrders.id],
  }),
  lines: many(returnLines),
}));

export const returnLinesRelations = relations(returnLines, ({ one }) => ({
  returnRequest: one(returnRequests, {
    fields: [returnLines.returnRequestId],
    references: [returnRequests.id],
  }),
  product: one(products, {
    fields: [returnLines.productId],
    references: [products.id],
  }),
}));
