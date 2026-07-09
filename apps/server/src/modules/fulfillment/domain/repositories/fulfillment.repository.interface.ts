import { StockReservation } from '../entities/stock-reservation.entity.js';
import { PickList } from '../entities/pick-list.entity.js';
import { PickTask } from '../entities/pick-task.entity.js';
import { Shipment } from '../entities/shipment.entity.js';
import { StockItemWithLocation } from '../strategies/pick.strategy.js';

export interface IFulfillmentRepository {
  // Stock Reservations
  findReservationById(id: string): Promise<StockReservation | null>;
  findReservationByIdWithLock(id: string): Promise<StockReservation | null>;
  findActiveReservationsByStockItem(stockItemId: string): Promise<StockReservation[]>;
  saveReservation(reservation: StockReservation): Promise<void>;
  listReservations(params: {
    limit: number;
    offset: number;
  }): Promise<{ reservations: StockReservation[]; total: number }>;

  // Bins / Stock Selection
  getAvailableStockForProduct(productId: string): Promise<StockItemWithLocation[]>;
  getAvailableStockForProductWithLock(productId: string): Promise<StockItemWithLocation[]>;

  // Pick Lists
  findPickListById(id: string): Promise<PickList | null>;
  findPickListByIdWithLock(id: string): Promise<PickList | null>;
  savePickList(pickList: PickList): Promise<void>;
  listPickLists(params: {
    limit: number;
    offset: number;
  }): Promise<{ pickLists: PickList[]; total: number }>;
  findTasksByPickList(pickListId: string): Promise<PickTask[]>;

  // Shipments
  findShipmentById(id: string): Promise<Shipment | null>;
  findShipmentByIdWithLock(id: string): Promise<Shipment | null>;
  saveShipment(shipment: Shipment): Promise<void>;
}
