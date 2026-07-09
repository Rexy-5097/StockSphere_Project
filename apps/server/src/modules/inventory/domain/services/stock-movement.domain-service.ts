import { StockItem } from '../entities/stock-item.entity.js';
import { InventoryLedgerEntry } from '../entities/inventory-ledger-entry.entity.js';
import { Location } from '../../../warehouse/domain/entities/location.entity.js';
import { Product } from '../../../product/domain/entities/product.entity.js';
import { LocationCapacityExceededException } from '../../../warehouse/domain/exceptions/warehouse-domain.exception.js';

export class StockMovementDomainService {
  /**
   * Evaluates capacity constraints and relocates stock from source to destination.
   * Modifies stock items and returns the corresponding ledger log.
   */
  public relocate(
    id: string,
    product: Product,
    sourceLocation: Location,
    destLocation: Location,
    sourceStock: StockItem,
    destStock: StockItem,
    qty: number,
    userId?: string
  ): InventoryLedgerEntry {
    if (qty <= 0) {
      throw new Error('Movement quantity must be greater than zero.');
    }

    // 1. Validate that source stock is sufficient
    sourceStock.deduct(qty);

    // 2. Validate destination location capacity limits
    const addedVolume = product.getUnitVolume() * qty;
    const addedWeight = product.getUnitWeight() * qty;

    if (
      !destLocation.hasVolumeCapacity(addedVolume) ||
      !destLocation.hasWeightCapacity(addedWeight)
    ) {
      throw new LocationCapacityExceededException();
    }

    // 3. Add to destination stock
    destStock.add(qty);

    // 4. Generate append-only ledger entry
    return InventoryLedgerEntry.create({
      id,
      transactionTime: new Date(),
      productId: product.getId(),
      sourceLocationId: sourceLocation.getId(),
      destinationLocationId: destLocation.getId(),
      quantity: qty,
      adjustmentReason: 'RELOCATION',
      userId,
    });
  }
}
