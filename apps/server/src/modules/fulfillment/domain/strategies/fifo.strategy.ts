import { PickStrategy, StockItemWithLocation } from './pick.strategy.js';

export class FIFOStrategy implements PickStrategy {
  public async selectBins(params: {
    productId: string;
    quantity: number;
    availableStock: StockItemWithLocation[];
  }): Promise<
    { stockItemId: string; locationId: string; quantityToAllocate: number; lotNumber?: string }[]
  > {
    const sorted = [...params.availableStock].sort(
      (a, b) => a.receivedDate.getTime() - b.receivedDate.getTime()
    );

    const allocations: {
      stockItemId: string;
      locationId: string;
      quantityToAllocate: number;
      lotNumber?: string;
    }[] = [];
    let remaining = params.quantity;

    for (const item of sorted) {
      if (remaining <= 0) break;
      const take = Math.min(item.quantity, remaining);
      if (take > 0) {
        allocations.push({
          stockItemId: item.id,
          locationId: item.locationId,
          quantityToAllocate: take,
          lotNumber: item.lotNumber,
        });
        remaining -= take;
      }
    }

    if (remaining > 0) {
      throw new Error(
        `Insufficient stock available to complete allocation request. Missing: ${remaining}`
      );
    }

    return allocations;
  }
}
