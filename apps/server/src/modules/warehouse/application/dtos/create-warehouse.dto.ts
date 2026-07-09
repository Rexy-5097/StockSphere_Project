export interface CreateWarehouseInputDTO {
  name: string;
  address?: string;
}

export interface CreateWarehouseOutputDTO {
  id: string;
  name: string;
  address?: string;
}
