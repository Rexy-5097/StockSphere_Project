export interface DispatchShipmentInputDTO {
  shipmentId: string;
  carrier: string;
  trackingNumber: string;
  vehicleNumber?: string;
  driverName?: string;
  dispatchGate?: string;
}

export interface DispatchShipmentResponseDTO {
  shipmentId: string;
  status: string;
  dispatchedAt: string;
}
