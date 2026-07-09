export interface ProductResponseDTO {
  id: string;
  categoryId: string;
  sku: string;
  name: string;
  uom: string;
  unitVolume: number;
  unitWeight: number;
  barcode: string; // Generated Barcode value (Code 128)
  qrCode: string; // Generated QR Code URL/payload reference
  imageMetadata?: {
    imageKey: string;
    uploadedAt: string;
  };
}
