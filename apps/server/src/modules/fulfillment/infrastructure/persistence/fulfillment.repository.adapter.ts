import { eq, and, sql, count } from 'drizzle-orm';
import { IFulfillmentRepository } from '../../domain/repositories/fulfillment.repository.interface.js';
import { StockReservation } from '../../domain/entities/stock-reservation.entity.js';
import { PickList } from '../../domain/entities/pick-list.entity.js';
import { PickTask } from '../../domain/entities/pick-task.entity.js';
import { Shipment } from '../../domain/entities/shipment.entity.js';
import { StockItemWithLocation } from '../../domain/strategies/pick.strategy.js';
import { db } from '../../../../core/database/db.js';
import { getClient } from '../../../../core/database/transaction-context.js';
import { stockItems } from '../../../inventory/infrastructure/persistence/inventory.schema.js';
import { locations } from '../../../warehouse/infrastructure/persistence/warehouse.schema.js';
import {
  stockReservations,
  pickLists,
  pickTasks,
  shipments,
  cartons,
} from './fulfillment.schema.js';
import { FulfillmentMapper } from './fulfillment.mapper.js';
import { MeasurePerformance } from '../../../../core/http/metrics.js';
import { mapDatabaseException } from '../../../../core/database/database-exception.mapper.js';

export class FulfillmentRepositoryAdapter implements IFulfillmentRepository {
  @MeasurePerformance()
  public async findReservationById(id: string): Promise<StockReservation | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(stockReservations)
        .where(eq(stockReservations.id, id));
      if (!row) return null;
      return FulfillmentMapper.toDomainReservation(row);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findReservationByIdWithLock(id: string): Promise<StockReservation | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(stockReservations)
        .where(eq(stockReservations.id, id))
        .for('update');
      if (!row) return null;
      return FulfillmentMapper.toDomainReservation(row);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findActiveReservationsByStockItem(stockItemId: string): Promise<StockReservation[]> {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(stockReservations)
        .where(
          and(
            eq(stockReservations.stockItemId, stockItemId),
            eq(stockReservations.status, 'RESERVED'),
            sql`${stockReservations.expiresAt} > NOW()`
          )
        );
      return rows.map((r) => FulfillmentMapper.toDomainReservation(r));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async saveReservation(reservation: StockReservation): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(stockReservations)
        .values({
          id: reservation.getId(),
          stockItemId: reservation.getStockItemId(),
          productId: reservation.getProductId(),
          locationId: reservation.getLocationId(),
          reservedQuantity: String(reservation.getReservedQuantity()),
          pickedQuantity: String(reservation.getPickedQuantity()),
          remainingQuantity: String(reservation.getRemainingQuantity()),
          orderId: reservation.getOrderId() ?? null,
          pickListId: reservation.getPickListId() ?? null,
          reservedBy: reservation.getReservedBy() ?? null,
          reservedAt: reservation.getReservedAt(),
          expiresAt: reservation.getExpiresAt(),
          status: reservation.getStatus(),
        })
        .onConflictDoUpdate({
          target: stockReservations.id,
          set: {
            pickedQuantity: String(reservation.getPickedQuantity()),
            remainingQuantity: String(reservation.getRemainingQuantity()),
            pickListId: reservation.getPickListId() ?? null,
            status: reservation.getStatus(),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async listReservations(params: {
    limit: number;
    offset: number;
  }): Promise<{ reservations: StockReservation[]; total: number }> {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(stockReservations)
        .limit(params.limit)
        .offset(params.offset);

      const [totalCountRow] = await client.select({ value: count() }).from(stockReservations);

      return {
        reservations: rows.map((r) => FulfillmentMapper.toDomainReservation(r)),
        total: totalCountRow?.value || 0,
      };
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  private async fetchStockItemsWithLocations(
    productId: string,
    lock: boolean
  ): Promise<StockItemWithLocation[]> {
    const client = getClient(db);
    const query = client
      .select({
        id: stockItems.id,
        productId: stockItems.productId,
        locationId: stockItems.locationId,
        quantity: stockItems.quantity,
        lotNumber: stockItems.lotNumber,
        serialNumber: stockItems.serialNumber,
        receivedDate: stockItems.receivedDate,
        expiryDate: stockItems.expiryDate,
        x: locations.x,
        y: locations.y,
        z: locations.z,
      })
      .from(stockItems)
      .innerJoin(locations, eq(stockItems.locationId, locations.id))
      .where(eq(stockItems.productId, productId));

    const rows = lock ? await query.for('update') : await query;

    const stockItemsWithLoc: StockItemWithLocation[] = [];

    for (const row of rows) {
      // Find active reservations for this stock item
      let activeReservedSum = 0;
      const resRows = await client
        .select({
          reservedQuantity: stockReservations.reservedQuantity,
          pickedQuantity: stockReservations.pickedQuantity,
        })
        .from(stockReservations)
        .where(
          and(
            eq(stockReservations.stockItemId, row.id),
            eq(stockReservations.status, 'RESERVED'),
            sql`${stockReservations.expiresAt} > NOW()`
          )
        );

      for (const resRow of resRows) {
        activeReservedSum += Number(resRow.reservedQuantity) - Number(resRow.pickedQuantity);
      }

      const totalQty = Number(row.quantity);
      const availableQty = Math.max(0, totalQty - activeReservedSum);

      if (availableQty > 0) {
        stockItemsWithLoc.push({
          id: row.id,
          productId: row.productId,
          locationId: row.locationId,
          quantity: availableQty,
          lotNumber: row.lotNumber ?? undefined,
          serialNumber: row.serialNumber ?? undefined,
          receivedDate: row.receivedDate,
          expiryDate: row.expiryDate ?? undefined,
          x: row.x,
          y: row.y,
          z: row.z,
        });
      }
    }

    return stockItemsWithLoc;
  }

  @MeasurePerformance()
  public async getAvailableStockForProduct(productId: string): Promise<StockItemWithLocation[]> {
    try {
      return await this.fetchStockItemsWithLocations(productId, false);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async getAvailableStockForProductWithLock(
    productId: string
  ): Promise<StockItemWithLocation[]> {
    try {
      return await this.fetchStockItemsWithLocations(productId, true);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findPickListById(id: string): Promise<PickList | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(pickLists).where(eq(pickLists.id, id));
      if (!row) return null;

      const tasks = await this.findTasksByPickList(id);
      return FulfillmentMapper.toDomainPickList(row, tasks);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findPickListByIdWithLock(id: string): Promise<PickList | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(pickLists).where(eq(pickLists.id, id)).for('update');
      if (!row) return null;

      // Lock Tasks
      const taskRows = await client
        .select()
        .from(pickTasks)
        .where(eq(pickTasks.pickListId, id))
        .for('update');
      const tasks = taskRows.map((r) => FulfillmentMapper.toDomainPickTask(r));

      return FulfillmentMapper.toDomainPickList(row, tasks);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async savePickList(pickList: PickList): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(pickLists)
        .values({
          id: pickList.getId(),
          pickListNumber: pickList.getPickListNumber(),
          status: pickList.getStatus(),
          warehouseId: pickList.getWarehouseId(),
          strategy: pickList.getStrategy(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: pickLists.id,
          set: {
            status: pickList.getStatus(),
            updatedAt: new Date(),
          },
        });

      // Synchronize Tasks
      for (const task of pickList.getTasks()) {
        await client
          .insert(pickTasks)
          .values({
            id: task.getId(),
            pickListId: pickList.getId(),
            productId: task.getProductId(),
            sourceLocationId: task.getSourceLocationId(),
            quantity: String(task.getQuantity()),
            quantityPicked: String(task.getQuantityPicked()),
            status: task.getStatus(),
            lotNumber: task.getLotNumber() ?? null,
            reservationId: task.getReservationId(),
            assignedTo: task.getAssignedTo() ?? null,
            startedAt: task.getStartedAt() ?? null,
            completedAt: task.getCompletedAt() ?? null,
            duration: task.getDuration() ?? null,
          })
          .onConflictDoUpdate({
            target: pickTasks.id,
            set: {
              quantityPicked: String(task.getQuantityPicked()),
              status: task.getStatus(),
              assignedTo: task.getAssignedTo() ?? null,
              startedAt: task.getStartedAt() ?? null,
              completedAt: task.getCompletedAt() ?? null,
              duration: task.getDuration() ?? null,
            },
          });
      }
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async listPickLists(params: {
    limit: number;
    offset: number;
  }): Promise<{ pickLists: PickList[]; total: number }> {
    try {
      const client = getClient(db);
      const rows = await client.select().from(pickLists).limit(params.limit).offset(params.offset);

      const [totalCountRow] = await client.select({ value: count() }).from(pickLists);

      const items: PickList[] = [];
      for (const row of rows) {
        const tasks = await this.findTasksByPickList(row.id);
        items.push(FulfillmentMapper.toDomainPickList(row, tasks));
      }

      return {
        pickLists: items,
        total: totalCountRow?.value || 0,
      };
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findTasksByPickList(pickListId: string): Promise<PickTask[]> {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(pickTasks)
        .where(eq(pickTasks.pickListId, pickListId));
      return rows.map((r) => FulfillmentMapper.toDomainPickTask(r));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findShipmentById(id: string): Promise<Shipment | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(shipments).where(eq(shipments.id, id));
      if (!row) return null;

      const cartonRows = await client.select().from(cartons).where(eq(cartons.shipmentId, id));
      const cartonsDomain = cartonRows.map((r) => FulfillmentMapper.toDomainCarton(r));

      return FulfillmentMapper.toDomainShipment(row, cartonsDomain);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findShipmentByIdWithLock(id: string): Promise<Shipment | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(shipments).where(eq(shipments.id, id)).for('update');
      if (!row) return null;

      const cartonRows = await client
        .select()
        .from(cartons)
        .where(eq(cartons.shipmentId, id))
        .for('update');
      const cartonsDomain = cartonRows.map((r) => FulfillmentMapper.toDomainCarton(r));

      return FulfillmentMapper.toDomainShipment(row, cartonsDomain);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async saveShipment(shipment: Shipment): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(shipments)
        .values({
          id: shipment.getId(),
          shipmentNumber: shipment.getShipmentNumber(),
          status: shipment.getStatus(),
          carrier: shipment.getCarrier() ?? null,
          trackingNumber: shipment.getTrackingNumber() ?? null,
          vehicleNumber: shipment.getVehicleNumber() ?? null,
          driverName: shipment.getDriverName() ?? null,
          dispatchGate: shipment.getDispatchGate() ?? null,
          dispatchTime: shipment.getDispatchTime() ?? null,
          estimatedDelivery: shipment['props'].estimatedDelivery ?? null,
          actualDelivery: shipment['props'].actualDelivery ?? null,
          deliveryAttemptCount: shipment['props'].deliveryAttemptCount ?? 0,
          receiverName: shipment['props'].receiverName ?? null,
          receiverSignature: shipment['props'].receiverSignature ?? null,
          proofOfDelivery: shipment['props'].proofOfDelivery ?? null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: shipments.id,
          set: {
            status: shipment.getStatus(),
            carrier: shipment.getCarrier() ?? null,
            trackingNumber: shipment.getTrackingNumber() ?? null,
            vehicleNumber: shipment.getVehicleNumber() ?? null,
            driverName: shipment.getDriverName() ?? null,
            dispatchGate: shipment.getDispatchGate() ?? null,
            dispatchTime: shipment.getDispatchTime() ?? null,
            estimatedDelivery: shipment['props'].estimatedDelivery ?? null,
            actualDelivery: shipment['props'].actualDelivery ?? null,
            deliveryAttemptCount: shipment['props'].deliveryAttemptCount ?? 0,
            receiverName: shipment['props'].receiverName ?? null,
            receiverSignature: shipment['props'].receiverSignature ?? null,
            proofOfDelivery: shipment['props'].proofOfDelivery ?? null,
            updatedAt: new Date(),
          },
        });

      // cartons
      const cartonsDomain = shipment.getCartons();
      for (const carton of cartonsDomain) {
        await client
          .insert(cartons)
          .values({
            id: carton.getId(),
            shipmentId: shipment.getId(),
            cartonNumber: carton.getCartonNumber(),
            barcode: carton.getBarcode(),
            labelUrl: carton.getLabelUrl() ?? null,
            sealNumber: carton.getSealNumber() ?? null,
            length: String(carton.getLength()),
            width: String(carton.getWidth()),
            height: String(carton.getHeight()),
            weight: String(carton.getWeight()),
            contents: carton.getContents(),
          })
          .onConflictDoUpdate({
            target: cartons.id,
            set: {
              sealNumber: carton.getSealNumber() ?? null,
              weight: String(carton.getWeight()),
            },
          });
      }
    } catch (error) {
      mapDatabaseException(error);
    }
  }
}
