export interface SalesOrderLineInputDTO {
  productId: string;
  orderedQuantity: number;
  unitPrice: number;
  discount?: number;
  tax?: number;
}

export interface CreateSalesOrderInputDTO {
  customerId: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  requestedShipDate?: string;
  promisedShipDate?: string;
  shippingMethod?: string;
  paymentMethod?: string;
  notes?: string;
  lines: SalesOrderLineInputDTO[];
}

export interface SalesOrderLineResponseDTO {
  productId: string;
  orderedQuantity: number;
  allocatedQuantity: number;
  pickedQuantity: number;
  packedQuantity: number;
  shippedQuantity: number;
  returnedQuantity: number;
  unitPrice: number;
  discount: number;
  tax: number;
}

export interface SalesOrderResponseDTO {
  id: string;
  orderNumber: string;
  customerId: string;
  priority: string;
  orderSource: string;
  requestedShipDate?: string;
  promisedShipDate?: string;
  shippingMethod?: string;
  paymentStatus: string;
  totalAmount: number;
  notes?: string;
  status: string;
  shipmentId?: string;
  lines: SalesOrderLineResponseDTO[];
  createdAt: string;
  updatedAt: string;
}
