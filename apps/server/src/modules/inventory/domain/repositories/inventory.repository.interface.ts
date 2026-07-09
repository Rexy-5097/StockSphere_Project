import { StockItem } from '../entities/stock-item.entity.js';
import { InventoryLedgerEntry } from '../entities/inventory-ledger-entry.entity.js';

export interface LowStockResult {
  productId: string;
  sku: string;
  name: string;
  totalQuantity: number;
}

export interface OutOfStockResult {
  productId: string;
  sku: string;
  name: string;
}

export interface InventoryDashboardSummary {
  totalSkus: number;
  totalQuantity: number;
  lowStockAlertsCount: number;
  outOfStockAlertsCount: number;
}

export interface IInventoryRepository {
  findById(id: string): Promise<StockItem | null>;
  findByProductAndLocation(productId: string, locationId: string): Promise<StockItem | null>;
  findByProductAndLocationWithLock(
    productId: string,
    locationId: string
  ): Promise<StockItem | null>;
  save(stockItem: StockItem): Promise<void>;
  saveLedgerEntry(entry: InventoryLedgerEntry): Promise<void>;
  findLedger(params: {
    productId?: string;
    sourceLocationId?: string;
    destinationLocationId?: string;
    limit: number;
    offset: number;
  }): Promise<{ entries: InventoryLedgerEntry[]; totalCount: number }>;
  findStockItems(params: {
    productId?: string;
    locationId?: string;
    limit: number;
    offset: number;
  }): Promise<{ items: StockItem[]; totalCount: number }>;
  findStockItemsByCursor(params: {
    cursor?: string;
    limit: number;
  }): Promise<{ items: StockItem[]; nextCursor?: string }>;
  findLowStock(threshold: number): Promise<LowStockResult[]>;
  findOutOfStock(): Promise<OutOfStockResult[]>;
  getDashboardSummary(lowStockThreshold: number): Promise<InventoryDashboardSummary>;
}
