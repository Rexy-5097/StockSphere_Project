import { db } from './db.js';
import { users } from '../../modules/iam/infrastructure/persistence/iam.schema.js';
import {
  warehouses,
  zones,
  locations,
} from '../../modules/warehouse/infrastructure/persistence/warehouse.schema.js';
import {
  categories,
  products,
} from '../../modules/product/infrastructure/persistence/product.schema.js';
import {
  suppliers,
  purchaseOrders,
  purchaseOrderLines,
} from '../../modules/purchase/infrastructure/persistence/purchase.schema.js';

export async function seedDatabase() {
  console.info('Starting database seeding...');

  try {
    // 1. Seed IAM User
    const [adminUser] = await db
      .insert(users)
      .values({
        email: 'admin@stocksphere.com',
        passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$dummyhashforlocaldevseedonly',
        role: 'WMS_ADMIN',
        isActive: true,
      })
      .returning();

    console.info(`Seeded User: ${adminUser.email}`);

    // 2. Seed Warehouse Topography
    const [warehouse] = await db
      .insert(warehouses)
      .values({
        name: 'Central Logistics Hub',
        address: '100 Distribution Way, Sector 4',
        createdBy: adminUser.id,
      })
      .returning();

    const [dryZone] = await db
      .insert(zones)
      .values({
        warehouseId: warehouse.id,
        name: 'Dry Rack Storage',
        temperatureZone: 'AMBIENT',
        createdBy: adminUser.id,
      })
      .returning();

    const [coldZone] = await db
      .insert(zones)
      .values({
        warehouseId: warehouse.id,
        name: 'Chilled Fresh Box',
        temperatureZone: 'CHILLED',
        createdBy: adminUser.id,
      })
      .returning();

    const [dryLocation] = await db
      .insert(locations)
      .values({
        zoneId: dryZone.id,
        code: 'A01-R01-S01-B01',
        maxVolume: '150.0000',
        maxWeight: '500.00',
        createdBy: adminUser.id,
      })
      .returning();

    const [coldLocation] = await db
      .insert(locations)
      .values({
        zoneId: coldZone.id,
        code: 'C01-R01-S01-B01',
        maxVolume: '50.0000',
        maxWeight: '200.00',
        createdBy: adminUser.id,
      })
      .returning();

    console.info(
      `Seeded Warehouse: ${warehouse.name} with Locations: ${dryLocation.code}, ${coldLocation.code}`
    );

    // 3. Seed Catalog Categories & Products
    const [groceryCategory] = await db
      .insert(categories)
      .values({
        name: 'Grocery & Beverages',
        description: 'Standard edible dry and ambient goods',
        createdBy: adminUser.id,
      })
      .returning();

    const [dairyCategory] = await db
      .insert(categories)
      .values({
        name: 'Dairy & Chilled',
        description: 'Chilled dairy and fresh items',
        parentId: groceryCategory.id,
        createdBy: adminUser.id,
      })
      .returning();

    const [oatMilkProduct] = await db
      .insert(products)
      .values({
        categoryId: groceryCategory.id,
        sku: 'PROD-OAT-MILK-1L',
        name: 'Oat Milk 1L Barista Edition',
        uom: 'EACH',
        unitVolume: '0.0015',
        unitWeight: '1.05',
        createdBy: adminUser.id,
      })
      .returning();

    const [chipotleProduct] = await db
      .insert(products)
      .values({
        categoryId: dairyCategory.id,
        sku: 'PROD-CHIPOTLE-SAUCE',
        name: 'Creamy Chipotle Sauce 400g',
        uom: 'EACH',
        unitVolume: '0.0008',
        unitWeight: '0.45',
        createdBy: adminUser.id,
      })
      .returning();

    console.info(`Seeded Categories and Products: ${oatMilkProduct.sku}, ${chipotleProduct.sku}`);

    // 4. Seed Suppliers and Purchase Orders
    const [supplier] = await db
      .insert(suppliers)
      .values({
        supplierCode: 'SUP-OATLY',
        legalName: 'Oatly Global Distribution',
        contactInfo: 'orders@oatly.com',
        createdBy: adminUser.id,
      })
      .returning();

    const [po] = await db
      .insert(purchaseOrders)
      .values({
        supplierId: supplier.id,
        poNumber: 'PO-2026-0001',
        status: 'SUBMITTED',
        createdBy: adminUser.id,
      })
      .returning();

    await db.insert(purchaseOrderLines).values([
      {
        purchaseOrderId: po.id,
        productId: oatMilkProduct.id,
        quantityOrdered: '1000.0000',
        quantityReceived: '600.0000', // Staged partial receiving status simulation
        unitCost: '1.50',
        unitPrice: '1.50',
        uom: 'PCS',
      },
      {
        purchaseOrderId: po.id,
        productId: chipotleProduct.id,
        quantityOrdered: '500.0000',
        quantityReceived: '500.0000',
        unitCost: '2.20',
        unitPrice: '2.20',
        uom: 'PCS',
      },
    ]);

    console.info(`Seeded Suppliers & Purchase Order: ${po.poNumber}`);
    console.info('Database seeding completed successfully.');
  } catch (error) {
    console.error('Seeding process encountered an exception:', error);
    throw error;
  }
}
