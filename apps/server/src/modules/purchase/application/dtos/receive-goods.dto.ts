export interface ReceiveGoodsLineDTO {
  purchaseOrderLineId: string;
  quantityReceived: number;
  locationId: string; // Line-level location routing
  lotNumber?: string;
  serialNumber?: string;
  receivedCondition?: 'GOOD' | 'DAMAGED' | 'QUARANTINE' | 'RETURNED';
}

export interface ReceiveGoodsInputDTO {
  purchaseOrderId: string;
  warehouseId: string; // Header-level warehouse selection
  receiptNumber: string;
  lines: ReceiveGoodsLineDTO[];
}

export interface ReceiveGoodsOutputDTO {
  goodsReceiptId: string;
  purchaseOrderId: string;
  receiptNumber: string;
  poStatus: string;
  receivedAt: string;
}
