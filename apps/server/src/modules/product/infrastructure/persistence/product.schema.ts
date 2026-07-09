import { pgTable, varchar, decimal, uuid } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import {
  primaryKeyHelper,
  fullAuditHelper,
  softDeleteHelper,
} from '../../../../core/database/schema-helpers.js';

/**
 * Categories Table
 * Hierarchical classification for catalog indexing.
 */
export const categories = pgTable('categories', {
  ...primaryKeyHelper,
  name: varchar('name', { length: 100 }).unique().notNull(),
  description: varchar('description', { length: 255 }),
  parentId: uuid('parent_id'), // Self-referential hierarchy
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Products Table
 * Master catalog items with dimensional footprints.
 */
export const products = pgTable('products', {
  ...primaryKeyHelper,
  categoryId: uuid('category_id')
    .references(() => categories.id, { onDelete: 'restrict' }) // Prevent deleting categories that classify active products
    .notNull(),
  sku: varchar('sku', { length: 100 }).unique().notNull(), // Alphanumeric catalog code
  name: varchar('name', { length: 150 }).notNull(),
  uom: varchar('uom', { length: 50 }).default('EACH').notNull(), // EACH, CASE, PALLET
  unitVolume: decimal('unit_volume', { precision: 10, scale: 4 }).notNull(), // cubic meters
  unitWeight: decimal('unit_weight', { precision: 10, scale: 2 }).notNull(), // kilograms
  ...fullAuditHelper,
  ...softDeleteHelper,
});

/**
 * Relationships
 */
export const categoriesRelations = relations(categories, ({ one, many }) => ({
  parent: one(categories, {
    fields: [categories.parentId],
    references: [categories.id],
    relationName: 'category_hierarchy',
  }),
  children: many(categories, {
    relationName: 'category_hierarchy',
  }),
  products: many(products),
}));

export const productsRelations = relations(products, ({ one }) => ({
  category: one(categories, {
    fields: [products.categoryId],
    references: [categories.id],
  }),
}));
