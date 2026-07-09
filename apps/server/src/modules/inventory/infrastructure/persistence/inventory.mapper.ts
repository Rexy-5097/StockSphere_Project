import { StockItem } from '../../domain/entities/stock-item.entity.js';
import { InventoryLedgerEntry } from '../../domain/entities/inventory-ledger-entry.entity.js';

export class InventoryMapper {
  public static toDomainStockItem(dbStockItem: {
    id: string;
    locationId: string;
    productId: string;
    quantity: string | number;
    lotNumber?: string | null;
    serialNumber?: string | null;
    receivedDate?: Date | null;
  }): StockItem {
    return StockItem.create({
      id: dbStockItem.id,
      locationId: dbStockItem.locationId,
      productId: dbStockItem.productId,
      quantity: Number(dbStockItem.quantity),
      lotNumber: dbStockItem.lotNumber || undefined,
      serialNumber: dbStockItem.serialNumber || undefined,
      receivedDate: dbStockItem.receivedDate || undefined,
    });
  }

  public static toDomainLedgerEntry(dbEntry: {
    id: string;
    transactionTime: Date;
    productId: string;
    sourceLocationId?: string | null;
    destinationLocationId?: string | null;
    quantity: string | number;
    adjustmentReason: string;
    userId?: string | null;
  }): InventoryLedgerEntry {
    return InventoryLedgerEntry.create({
      id: dbEntry.id,
      transactionTime: dbEntry.transactionTime,
      productId: dbEntry.productId,
      sourceLocationId: dbEntry.sourceLocationId || undefined,
      destinationLocationId: dbEntry.destinationLocationId || undefined,
      quantity: Number(dbEntry.quantity),
      adjustmentReason: dbEntry.adjustmentReason,
      userId: dbEntry.userId || undefined,
    });
  }
}
