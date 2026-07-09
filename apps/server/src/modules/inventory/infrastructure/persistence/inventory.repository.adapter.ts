import { eq, and, gt, sql, desc, asc } from 'drizzle-orm';
import {
  IInventoryRepository,
  LowStockResult,
  OutOfStockResult,
  InventoryDashboardSummary,
} from '../../domain/repositories/inventory.repository.interface.js';
import { StockItem } from '../../domain/entities/stock-item.entity.js';
import { InventoryLedgerEntry } from '../../domain/entities/inventory-ledger-entry.entity.js';
import { db } from '../../../../core/database/db.js';
import { getClient } from '../../../../core/database/transaction-context.js';
import { stockItems, inventoryLedger } from './inventory.schema.js';
import { products } from '../../../product/infrastructure/persistence/product.schema.js';
import { InventoryMapper } from './inventory.mapper.js';
import { MeasurePerformance } from '../../../../core/http/metrics.js';
import { mapDatabaseException } from '../../../../core/database/database-exception.mapper.js';

export class InventoryRepositoryAdapter implements IInventoryRepository {
  @MeasurePerformance()
  public async findById(id: string): Promise<StockItem | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(stockItems).where(eq(stockItems.id, id));
      if (!row) return null;
      return InventoryMapper.toDomainStockItem(row);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findByProductAndLocation(
    productId: string,
    locationId: string
  ): Promise<StockItem | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(stockItems)
        .where(and(eq(stockItems.productId, productId), eq(stockItems.locationId, locationId)));
      if (!row) return null;
      return InventoryMapper.toDomainStockItem(row);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findByProductAndLocationWithLock(
    productId: string,
    locationId: string
  ): Promise<StockItem | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(stockItems)
        .where(and(eq(stockItems.productId, productId), eq(stockItems.locationId, locationId)))
        .for('update');
      if (!row) return null;
      return InventoryMapper.toDomainStockItem(row);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async save(stockItem: StockItem): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(stockItems)
        .values({
          id: stockItem.getId(),
          locationId: stockItem.getLocationId(),
          productId: stockItem.getProductId(),
          quantity: String(stockItem.getQuantity()),
          lotNumber: stockItem.getLotNumber() || null,
          serialNumber: stockItem.getSerialNumber() || null,
          receivedDate: stockItem.getReceivedDate(),
        })
        .onConflictDoUpdate({
          target: stockItems.id,
          set: {
            quantity: String(stockItem.getQuantity()),
            lotNumber: stockItem.getLotNumber() || null,
            serialNumber: stockItem.getSerialNumber() || null,
            receivedDate: stockItem.getReceivedDate(),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async saveLedgerEntry(entry: InventoryLedgerEntry): Promise<void> {
    try {
      const client = getClient(db);
      await client.insert(inventoryLedger).values({
        id: entry.getId(),
        transactionTime: entry.getTransactionTime(),
        productId: entry.getProductId(),
        sourceLocationId: entry.getSourceLocationId() || null,
        destinationLocationId: entry.getDestinationLocationId() || null,
        quantity: String(entry.getQuantity()),
        adjustmentReason: entry.getAdjustmentReason(),
        userId: entry.getUserId() || null,
      });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findLedger(params: {
    productId?: string;
    sourceLocationId?: string;
    destinationLocationId?: string;
    limit: number;
    offset: number;
  }): Promise<{ entries: InventoryLedgerEntry[]; totalCount: number }> {
    try {
      const client = getClient(db);
      const conditions = [];

      if (params.productId) {
        conditions.push(eq(inventoryLedger.productId, params.productId));
      }
      if (params.sourceLocationId) {
        conditions.push(eq(inventoryLedger.sourceLocationId, params.sourceLocationId));
      }
      if (params.destinationLocationId) {
        conditions.push(eq(inventoryLedger.destinationLocationId, params.destinationLocationId));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [countResult] = await client
        .select({ count: sql<number>`count(*)::int` })
        .from(inventoryLedger)
        .where(whereClause);

      const rows = await client
        .select()
        .from(inventoryLedger)
        .where(whereClause)
        .orderBy(desc(inventoryLedger.transactionTime))
        .limit(params.limit)
        .offset(params.offset);

      return {
        entries: rows.map((r) => InventoryMapper.toDomainLedgerEntry(r)),
        totalCount: countResult?.count || 0,
      };
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findStockItems(params: {
    productId?: string;
    locationId?: string;
    limit: number;
    offset: number;
  }): Promise<{ items: StockItem[]; totalCount: number }> {
    try {
      const client = getClient(db);
      const conditions = [];

      if (params.productId) {
        conditions.push(eq(stockItems.productId, params.productId));
      }
      if (params.locationId) {
        conditions.push(eq(stockItems.locationId, params.locationId));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [countResult] = await client
        .select({ count: sql<number>`count(*)::int` })
        .from(stockItems)
        .where(whereClause);

      const rows = await client
        .select()
        .from(stockItems)
        .where(whereClause)
        .orderBy(desc(stockItems.receivedDate))
        .limit(params.limit)
        .offset(params.offset);

      return {
        items: rows.map((r) => InventoryMapper.toDomainStockItem(r)),
        totalCount: countResult?.count || 0,
      };
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findStockItemsByCursor(params: {
    cursor?: string;
    limit: number;
  }): Promise<{ items: StockItem[]; nextCursor?: string }> {
    try {
      const client = getClient(db);
      const conditions = [];

      if (params.cursor) {
        conditions.push(gt(stockItems.id, params.cursor));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const rows = await client
        .select()
        .from(stockItems)
        .where(whereClause)
        .orderBy(asc(stockItems.id))
        .limit(params.limit + 1);

      const hasNext = rows.length > params.limit;
      const sliced = hasNext ? rows.slice(0, params.limit) : rows;
      const nextCursor = hasNext && sliced.length > 0 ? sliced[sliced.length - 1].id : undefined;

      return {
        items: sliced.map((r) => InventoryMapper.toDomainStockItem(r)),
        nextCursor,
      };
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findLowStock(threshold: number): Promise<LowStockResult[]> {
    try {
      const client = getClient(db);
      const rows = await client
        .select({
          productId: stockItems.productId,
          sku: products.sku,
          name: products.name,
          totalQuantity: sql<number>`sum(${stockItems.quantity})::int`,
        })
        .from(stockItems)
        .innerJoin(products, eq(stockItems.productId, products.id))
        .groupBy(stockItems.productId, products.sku, products.name)
        .having(sql`sum(${stockItems.quantity}) < ${threshold}`);

      return rows;
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findOutOfStock(): Promise<OutOfStockResult[]> {
    try {
      const client = getClient(db);
      const rows = await client
        .select({
          productId: products.id,
          sku: products.sku,
          name: products.name,
        })
        .from(products)
        .leftJoin(stockItems, eq(products.id, stockItems.productId))
        .groupBy(products.id, products.sku, products.name)
        .having(sql`coalesce(sum(${stockItems.quantity}), 0) = 0`);

      return rows;
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async getDashboardSummary(lowStockThreshold: number): Promise<InventoryDashboardSummary> {
    try {
      const client = getClient(db);

      const [totals] = await client
        .select({
          totalSkus: sql<number>`count(distinct ${stockItems.productId})::int`,
          totalQuantity: sql<number>`coalesce(sum(${stockItems.quantity}), 0)::int`,
        })
        .from(stockItems);

      const lowStockAlerts = await this.findLowStock(lowStockThreshold);
      const outOfStockAlerts = await this.findOutOfStock();

      return {
        totalSkus: totals?.totalSkus || 0,
        totalQuantity: totals?.totalQuantity || 0,
        lowStockAlertsCount: lowStockAlerts.length,
        outOfStockAlertsCount: outOfStockAlerts.length,
      };
    } catch (error) {
      mapDatabaseException(error);
    }
  }
}
