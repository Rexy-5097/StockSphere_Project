export interface PickTaskResponseDTO {
  id: string;
  productId: string;
  sourceLocationId: string;
  quantity: number;
  quantityPicked: number;
  status: string;
  lotNumber?: string;
  reservationId: string;
  assignedTo?: string;
  startedAt?: string;
  completedAt?: string;
  duration?: number;
}

export interface PickListResponseDTO {
  id: string;
  pickListNumber: string;
  status: string;
  warehouseId: string;
  strategy: string;
  tasks: PickTaskResponseDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface CreatePickListInputDTO {
  warehouseId: string;
  strategy: 'FIFO' | 'FEFO' | 'QTY_HIGH' | 'DIST_LOW';
  lines: { productId: string; quantity: number }[];
  currentCoordinates?: { x: number; y: number; z: number };
}
