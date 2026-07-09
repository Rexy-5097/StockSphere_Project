export interface UpdateProductInputDTO {
  id: string;
  categoryId?: string;
  name?: string;
  uom?: string;
  unitVolume?: number;
  unitWeight?: number;
}
