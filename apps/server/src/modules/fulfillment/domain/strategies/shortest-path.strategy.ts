import { PickStrategy, StockItemWithLocation } from './pick.strategy.js';

export class ShortestPathStrategy implements PickStrategy {
  public async selectBins(params: {
    productId: string;
    quantity: number;
    availableStock: StockItemWithLocation[];
    currentCoordinates?: { x: number; y: number; z: number };
  }): Promise<
    { stockItemId: string; locationId: string; quantityToAllocate: number; lotNumber?: string }[]
  > {
    const current = params.currentCoordinates || { x: 0, y: 0, z: 0 };

    const sorted = [...params.availableStock].sort((a, b) => {
      const distA =
        Math.abs(a.x - current.x) + Math.abs(a.y - current.y) + Math.abs(a.z - current.z);
      const distB =
        Math.abs(b.x - current.x) + Math.abs(b.y - current.y) + Math.abs(b.z - current.z);
      return distA - distB;
    });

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
