import { StockReservation } from '../../domain/entities/stock-reservation.entity.js';
import { PickList } from '../../domain/entities/pick-list.entity.js';
import { PickTask } from '../../domain/entities/pick-task.entity.js';
import { Shipment } from '../../domain/entities/shipment.entity.js';
import { Carton } from '../../domain/entities/carton.entity.js';

interface ReservationRow {
  id: string;
  stockItemId: string;
  productId: string;
  locationId: string;
  reservedQuantity: string | number;
  pickedQuantity: string | number;
  remainingQuantity: string | number;
  orderId?: string | null;
  pickListId?: string | null;
  reservedBy?: string | null;
  reservedAt: string | Date;
  expiresAt: string | Date;
  status: string;
}

interface PickTaskRow {
  id: string;
  pickListId: string;
  productId: string;
  sourceLocationId: string;
  quantity: string | number;
  quantityPicked: string | number;
  status: string;
  lotNumber?: string | null;
  reservationId: string;
  assignedTo?: string | null;
  startedAt?: string | Date | null;
  completedAt?: string | Date | null;
  duration?: string | number | null;
}

interface PickListRow {
  id: string;
  pickListNumber: string;
  status: string;
  warehouseId: string;
  strategy: string;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

interface CartonRow {
  id: string;
  shipmentId: string;
  cartonNumber: string;
  barcode: string;
  labelUrl?: string | null;
  sealNumber?: string | null;
  length: string | number;
  width: string | number;
  height: string | number;
  weight: string | number;
  contents: unknown;
}

interface ShipmentRow {
  id: string;
  shipmentNumber: string;
  status: string;
  carrier?: string | null;
  trackingNumber?: string | null;
  vehicleNumber?: string | null;
  driverName?: string | null;
  dispatchGate?: string | null;
  dispatchTime?: string | Date | null;
  estimatedDelivery?: string | Date | null;
  actualDelivery?: string | Date | null;
  deliveryAttemptCount?: string | number | null;
  receiverName?: string | null;
  receiverSignature?: string | null;
  proofOfDelivery?: string | null;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

export class FulfillmentMapper {
  public static toDomainReservation(row: ReservationRow): StockReservation {
    return StockReservation.create({
      id: row.id,
      stockItemId: row.stockItemId,
      productId: row.productId,
      locationId: row.locationId,
      reservedQuantity: Number(row.reservedQuantity),
      pickedQuantity: Number(row.pickedQuantity),
      remainingQuantity: Number(row.remainingQuantity),
      orderId: row.orderId ?? undefined,
      pickListId: row.pickListId ?? undefined,
      reservedBy: row.reservedBy ?? undefined,
      reservedAt: new Date(row.reservedAt),
      expiresAt: new Date(row.expiresAt),
      status: row.status as 'RESERVED' | 'PICKED' | 'SHIPPED' | 'RELEASED',
    });
  }

  public static toDomainPickTask(row: PickTaskRow): PickTask {
    return PickTask.create({
      id: row.id,
      pickListId: row.pickListId,
      productId: row.productId,
      sourceLocationId: row.sourceLocationId,
      quantity: Number(row.quantity),
      quantityPicked: Number(row.quantityPicked),
      status: row.status as 'PENDING' | 'PICKED' | 'CANCELLED',
      lotNumber: row.lotNumber ?? undefined,
      reservationId: row.reservationId,
      assignedTo: row.assignedTo ?? undefined,
      startedAt: row.startedAt ? new Date(row.startedAt) : undefined,
      completedAt: row.completedAt ? new Date(row.completedAt) : undefined,
      duration: row.duration ? Number(row.duration) : undefined,
    });
  }

  public static toDomainPickList(row: PickListRow, tasks: PickTask[] = []): PickList {
    return PickList.create({
      id: row.id,
      pickListNumber: row.pickListNumber,
      status: row.status as 'CREATED' | 'RELEASED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED',
      warehouseId: row.warehouseId,
      strategy: row.strategy as 'FIFO' | 'FEFO' | 'QTY_HIGH' | 'DIST_LOW',
      tasks,
      createdAt: row.createdAt ? new Date(row.createdAt) : undefined,
      updatedAt: row.updatedAt ? new Date(row.updatedAt) : undefined,
    });
  }

  public static toDomainCarton(row: CartonRow): Carton {
    return Carton.create({
      id: row.id,
      shipmentId: row.shipmentId,
      cartonNumber: row.cartonNumber,
      barcode: row.barcode,
      labelUrl: row.labelUrl ?? undefined,
      sealNumber: row.sealNumber ?? undefined,
      length: Number(row.length),
      width: Number(row.width),
      height: Number(row.height),
      weight: Number(row.weight),
      contents: (row.contents as { productId: string; quantity: number }[]) || [],
    });
  }

  public static toDomainShipment(row: ShipmentRow, cartons: Carton[] = []): Shipment {
    return Shipment.create({
      id: row.id,
      shipmentNumber: row.shipmentNumber,
      status: row.status as 'PENDING' | 'PACKED' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED',
      carrier: row.carrier ?? undefined,
      trackingNumber: row.trackingNumber ?? undefined,
      vehicleNumber: row.vehicleNumber ?? undefined,
      driverName: row.driverName ?? undefined,
      dispatchGate: row.dispatchGate ?? undefined,
      dispatchTime: row.dispatchTime ? new Date(row.dispatchTime) : undefined,
      estimatedDelivery: row.estimatedDelivery ? new Date(row.estimatedDelivery) : undefined,
      actualDelivery: row.actualDelivery ? new Date(row.actualDelivery) : undefined,
      deliveryAttemptCount: row.deliveryAttemptCount ? Number(row.deliveryAttemptCount) : undefined,
      receiverName: row.receiverName ?? undefined,
      receiverSignature: row.receiverSignature ?? undefined,
      proofOfDelivery: row.proofOfDelivery ?? undefined,
      cartons,
      createdAt: row.createdAt ? new Date(row.createdAt) : undefined,
      updatedAt: row.updatedAt ? new Date(row.updatedAt) : undefined,
    });
  }
}
