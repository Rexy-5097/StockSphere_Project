export interface CreateProductInputDTO {
  categoryId: string;
  sku: string;
  name: string;
  uom: string;
  unitVolume: number;
  unitWeight: number;
}

export interface CreateProductOutputDTO {
  id: string;
  categoryId: string;
  sku: string;
  name: string;
  uom: string;
  unitVolume: number;
  unitWeight: number;
}
