export interface StockInputDTO {
  productId: string;
  locationId: string;
  quantity: number;
  lotNumber?: string;
  serialNumber?: string;
  userId?: string;
}

export interface StockOutputDTO {
  productId: string;
  locationId: string;
  quantity: number;
  lotNumber?: string;
  serialNumber?: string;
  userId?: string;
}

export interface StockAdjustInputDTO {
  productId: string;
  locationId: string;
  quantity: number;
  adjustmentReason: string;
  userId?: string;
}

export interface CycleCountInputDTO {
  productId: string;
  locationId: string;
  actualQuantity: number;
  userId?: string;
}

export interface StockItemResponseDTO {
  id: string;
  productId: string;
  locationId: string;
  quantity: number;
  lotNumber?: string;
  serialNumber?: string;
  receivedDate: string;
}

export interface LedgerEntryResponseDTO {
  id: string;
  transactionTime: string;
  productId: string;
  sourceLocationId?: string;
  destinationLocationId?: string;
  quantity: number;
  adjustmentReason: string;
  userId?: string;
}
