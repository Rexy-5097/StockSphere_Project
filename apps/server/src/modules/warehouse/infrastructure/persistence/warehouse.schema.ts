import { pgTable, varchar, decimal, uuid, integer } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import {
  primaryKeyHelper,
  fullAuditHelper,
  softDeleteHelper,
} from '../../../../core/database/schema-helpers.js';

/**
 * Warehouses Table
 * Master record for physical warehouse plants.
 */
export const warehouses = pgTable('warehouses', {
  ...primaryKeyHelper,
  name: varchar('name', { length: 100 }).unique().notNull(),
  address: varchar('address', { length: 255 }),
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Zones Table
 * Physical segments of a warehouse (e.g., Cold, Dry, Heavy).
 */
export const zones = pgTable('zones', {
  ...primaryKeyHelper,
  warehouseId: uuid('warehouse_id')
    .references(() => warehouses.id, { onDelete: 'cascade' })
    .notNull(),
  name: varchar('name', { length: 100 }).notNull(),
  temperatureZone: varchar('temperature_zone', { length: 50 }).default('AMBIENT').notNull(), // AMBIENT, CHILLED, FROZEN
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Locations (Bins) Table
 * The atomic unit of storage coordinates (Aisle-Rack-Shelf-Bin).
 */
export const locations = pgTable('locations', {
  ...primaryKeyHelper,
  zoneId: uuid('zone_id')
    .references(() => zones.id, { onDelete: 'cascade' })
    .notNull(),
  code: varchar('code', { length: 50 }).unique().notNull(), // Unique absolute layout path
  maxVolume: decimal('max_volume', { precision: 10, scale: 4 }).notNull(), // cubic meters
  maxWeight: decimal('max_weight', { precision: 10, scale: 2 }).notNull(), // kilograms
  aisle: varchar('aisle', { length: 50 }),
  rack: varchar('rack', { length: 50 }),
  level: varchar('level', { length: 50 }),
  bin: varchar('bin', { length: 50 }),
  x: integer('x').default(0).notNull(),
  y: integer('y').default(0).notNull(),
  z: integer('z').default(0).notNull(),
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Relationships
 */
export const warehousesRelations = relations(warehouses, ({ many }) => ({
  zones: many(zones),
}));

export const zonesRelations = relations(zones, ({ one, many }) => ({
  warehouse: one(warehouses, {
    fields: [zones.warehouseId],
    references: [warehouses.id],
  }),
  locations: many(locations),
}));

export const locationsRelations = relations(locations, ({ one }) => ({
  zone: one(zones, {
    fields: [locations.zoneId],
    references: [zones.id],
  }),
}));
