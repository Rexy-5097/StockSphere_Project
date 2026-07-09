export interface PurchaseOrderLineInputDTO {
  productId: string;
  quantityOrdered: number;
  unitCost: number;
  taxRate?: number;
  discount?: number;
  uom: string;
  currency?: string;
  supplierSku?: string;
  manufacturerSku?: string;
  expectedDelivery?: string;
  remarks?: string;
}

export interface CreatePurchaseOrderInputDTO {
  supplierId: string;
  poNumber: string;
  lines: PurchaseOrderLineInputDTO[];
}

export interface UpdatePurchaseOrderInputDTO {
  id: string;
  lines: PurchaseOrderLineInputDTO[];
}

export interface PurchaseOrderLineResponseDTO {
  id: string;
  productId: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number;
  receivedCost: number;
  taxRate: number;
  discount: number;
  uom: string;
  currency: string;
  supplierSku?: string;
  manufacturerSku?: string;
  expectedDelivery?: string;
  remarks?: string;
  subtotal: number;
  taxAmount: number;
  total: number;
}

export interface PurchaseOrderResponseDTO {
  id: string;
  supplierId: string;
  poNumber: string;
  status: string;
  lines: PurchaseOrderLineResponseDTO[];
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  createdAt: string;
  updatedAt: string;
}
