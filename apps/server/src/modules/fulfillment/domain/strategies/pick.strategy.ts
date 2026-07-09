export interface StockItemWithLocation {
  id: string;
  productId: string;
  locationId: string;
  quantity: number;
  lotNumber?: string;
  serialNumber?: string;
  receivedDate: Date;
  expiryDate?: Date;
  x: number;
  y: number;
  z: number;
}

export interface PickStrategy {
  selectBins(params: {
    productId: string;
    quantity: number;
    availableStock: StockItemWithLocation[];
    currentCoordinates?: { x: number; y: number; z: number };
  }): Promise<
    { stockItemId: string; locationId: string; quantityToAllocate: number; lotNumber?: string }[]
  >;
}
