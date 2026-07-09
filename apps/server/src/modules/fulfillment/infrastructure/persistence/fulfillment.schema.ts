import { pgTable, decimal, uuid, varchar, timestamp, integer, jsonb } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import {
  primaryKeyHelper,
  fullAuditHelper,
  softDeleteHelper,
} from '../../../../core/database/schema-helpers.js';
import { stockItems } from '../../../inventory/infrastructure/persistence/inventory.schema.js';
import { products } from '../../../product/infrastructure/persistence/product.schema.js';
import {
  locations,
  warehouses,
} from '../../../warehouse/infrastructure/persistence/warehouse.schema.js';
import { users } from '../../../iam/infrastructure/persistence/iam.schema.js';

/**
 * Stock Reservations Table
 * Tracks allocated inventory chunks to prevent double-reservation.
 */
export const stockReservations = pgTable('stock_reservations', {
  ...primaryKeyHelper,
  stockItemId: uuid('stock_item_id')
    .references(() => stockItems.id, { onDelete: 'restrict' })
    .notNull(),
  productId: uuid('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  locationId: uuid('location_id')
    .references(() => locations.id, { onDelete: 'restrict' })
    .notNull(),
  reservedQuantity: decimal('reserved_quantity', { precision: 12, scale: 4 }).notNull(),
  pickedQuantity: decimal('picked_quantity', { precision: 12, scale: 4 })
    .default('0.0000')
    .notNull(),
  remainingQuantity: decimal('remaining_quantity', { precision: 12, scale: 4 }).notNull(),
  orderId: varchar('order_id', { length: 100 }),
  pickListId: uuid('pick_list_id'),
  reservedBy: uuid('reserved_by').references(() => users.id, { onDelete: 'restrict' }),
  reservedAt: timestamp('reserved_at', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  status: varchar('status', { length: 50 }).default('RESERVED').notNull(), // RESERVED, PICKED, SHIPPED, RELEASED
});

/**
 * Pick Lists Table
 * Outbound pick groups containing tasks for operators.
 */
export const pickLists = pgTable('pick_lists', {
  ...primaryKeyHelper,
  pickListNumber: varchar('pick_list_number', { length: 100 }).unique().notNull(),
  status: varchar('status', { length: 50 }).default('CREATED').notNull(), // CREATED, RELEASED, IN_PROGRESS, COMPLETED, CANCELLED
  warehouseId: uuid('warehouse_id')
    .references(() => warehouses.id, { onDelete: 'restrict' })
    .notNull(),
  strategy: varchar('strategy', { length: 50 }).default('FIFO').notNull(), // FIFO, FEFO, QTY_HIGH, DIST_LOW
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Pick Tasks Table
 * Atomic items within a pick list targeting specific bins/lots.
 */
export const pickTasks = pgTable('pick_tasks', {
  ...primaryKeyHelper,
  pickListId: uuid('pick_list_id')
    .references(() => pickLists.id, { onDelete: 'cascade' })
    .notNull(),
  productId: uuid('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  sourceLocationId: uuid('source_location_id')
    .references(() => locations.id, { onDelete: 'restrict' })
    .notNull(),
  quantity: decimal('quantity', { precision: 12, scale: 4 }).notNull(),
  quantityPicked: decimal('quantity_picked', { precision: 12, scale: 4 })
    .default('0.0000')
    .notNull(),
  status: varchar('status', { length: 50 }).default('PENDING').notNull(), // PENDING, PICKED, CANCELLED
  lotNumber: varchar('lot_number', { length: 100 }),
  reservationId: uuid('reservation_id')
    .references(() => stockReservations.id, { onDelete: 'restrict' })
    .notNull(),
  assignedTo: uuid('assigned_to').references(() => users.id, { onDelete: 'restrict' }),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  duration: integer('duration'), // duration in seconds
});

/**
 * Shipments Table
 * Track packed and dispatched shipments.
 */
export const shipments = pgTable('shipments', {
  ...primaryKeyHelper,
  shipmentNumber: varchar('shipment_number', { length: 100 }).unique().notNull(),
  status: varchar('status', { length: 50 }).default('PENDING').notNull(), // PENDING, PACKED, DISPATCHED, CANCELLED
  carrier: varchar('carrier', { length: 100 }),
  trackingNumber: varchar('tracking_number', { length: 150 }),
  vehicleNumber: varchar('vehicle_number', { length: 100 }),
  driverName: varchar('driver_name', { length: 100 }),
  dispatchGate: varchar('dispatch_gate', { length: 50 }),
  dispatchTime: timestamp('dispatch_time', { withTimezone: true }),
  estimatedDelivery: timestamp('estimated_delivery', { withTimezone: true }),
  actualDelivery: timestamp('actual_delivery', { withTimezone: true }),
  deliveryAttemptCount: integer('delivery_attempt_count').default(0).notNull(),
  proofOfDelivery: varchar('proof_of_delivery', { length: 255 }),
  receiverName: varchar('receiver_name', { length: 100 }),
  receiverSignature: varchar('receiver_signature', { length: 255 }),
  shippingCost: decimal('shipping_cost', { precision: 10, scale: 2 }).default('0.00').notNull(),
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Cartons Table
 * Individual box details in a packed shipment.
 */
export const cartons = pgTable('cartons', {
  ...primaryKeyHelper,
  shipmentId: uuid('shipment_id')
    .references(() => shipments.id, { onDelete: 'cascade' })
    .notNull(),
  cartonNumber: varchar('carton_number', { length: 100 }).notNull(),
  barcode: varchar('barcode', { length: 150 }).notNull(),
  labelUrl: varchar('label_url', { length: 255 }),
  sealNumber: varchar('seal_number', { length: 100 }),
  length: decimal('length', { precision: 8, scale: 2 }).notNull(),
  width: decimal('width', { precision: 8, scale: 2 }).notNull(),
  height: decimal('height', { precision: 8, scale: 2 }).notNull(),
  weight: decimal('weight', { precision: 8, scale: 2 }).notNull(),
  contents: jsonb('contents').notNull(), // JSON array: { productId, qty }[]
});

/**
 * Relationships Mappings
 */
export const stockReservationsRelations = relations(stockReservations, ({ one }) => ({
  stockItem: one(stockItems, {
    fields: [stockReservations.stockItemId],
    references: [stockItems.id],
  }),
  product: one(products, {
    fields: [stockReservations.productId],
    references: [products.id],
  }),
  location: one(locations, {
    fields: [stockReservations.locationId],
    references: [locations.id],
  }),
  user: one(users, {
    fields: [stockReservations.reservedBy],
    references: [users.id],
  }),
}));

export const pickListsRelations = relations(pickLists, ({ one, many }) => ({
  warehouse: one(warehouses, {
    fields: [pickLists.warehouseId],
    references: [warehouses.id],
  }),
  tasks: many(pickTasks),
}));

export const pickTasksRelations = relations(pickTasks, ({ one }) => ({
  pickList: one(pickLists, {
    fields: [pickTasks.pickListId],
    references: [pickLists.id],
  }),
  product: one(products, {
    fields: [pickTasks.productId],
    references: [products.id],
  }),
  sourceLocation: one(locations, {
    fields: [pickTasks.sourceLocationId],
    references: [locations.id],
  }),
  reservation: one(stockReservations, {
    fields: [pickTasks.reservationId],
    references: [stockReservations.id],
  }),
  user: one(users, {
    fields: [pickTasks.assignedTo],
    references: [users.id],
  }),
}));

export const shipmentsRelations = relations(shipments, ({ many }) => ({
  cartons: many(cartons),
}));

export const cartonsRelations = relations(cartons, ({ one }) => ({
  shipment: one(shipments, {
    fields: [cartons.shipmentId],
    references: [shipments.id],
  }),
}));
