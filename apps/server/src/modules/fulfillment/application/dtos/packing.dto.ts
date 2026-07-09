export interface CartonInputDTO {
  cartonNumber: string;
  barcode: string;
  labelUrl?: string;
  sealNumber?: string;
  length: number;
  width: number;
  height: number;
  weight: number;
  contents: { productId: string; quantity: number }[];
}

export interface PackShipmentInputDTO {
  shipmentId: string;
  cartons: CartonInputDTO[];
}

export interface PackShipmentResponseDTO {
  shipmentId: string;
  status: string;
  cartonsCount: number;
}
