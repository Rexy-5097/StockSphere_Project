export interface CreateReservationInputDTO {
  productId: string;
  quantity: number;
  warehouseId: string;
  expiresInMinutes?: number;
  orderId?: string;
}

export interface ReservationResponseDTO {
  id: string;
  stockItemId: string;
  productId: string;
  locationId: string;
  reservedQuantity: number;
  pickedQuantity: number;
  remainingQuantity: number;
  orderId?: string;
  pickListId?: string;
  reservedBy?: string;
  reservedAt: string;
  expiresAt: string;
  status: string;
}
