import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { IFulfillmentRepository } from '../../domain/repositories/fulfillment.repository.interface.js';
import { IInventoryRepository } from '../../../inventory/domain/repositories/inventory.repository.interface.js';
import { InventoryLedgerEntry } from '../../../inventory/domain/entities/inventory-ledger-entry.entity.js';
import { DispatchShipmentInputDTO, DispatchShipmentResponseDTO } from '../dtos/dispatch.dto.js';

export class DispatchShipmentUseCase {
  constructor(
    private readonly repo: IFulfillmentRepository,
    private readonly inventoryRepo: IInventoryRepository,
    private readonly txManager: ITransactionManager,
    private readonly eventPublisher: IEventPublisher,
    private readonly uuidGenerator: IUUIDGenerator,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(
    input: DispatchShipmentInputDTO
  ): Promise<Result<DispatchShipmentResponseDTO>> {
    try {
      return await this.txManager.execute(async () => {
        // 1. Lock shipment row
        const shipment = await this.repo.findShipmentByIdWithLock(input.shipmentId);
        if (!shipment) {
          return Result.notFound(new Error(`Shipment with ID: ${input.shipmentId} not found.`));
        }

        // Loop packed cartons and process contents
        for (const carton of shipment.getCartons()) {
          for (const content of carton.getContents()) {
            // Find active reservations for this shipment/order
            // For simple implementation, let's list reservations for this product
            const { reservations } = await this.repo.listReservations({ limit: 100, offset: 0 });
            const matchingReservations = reservations.filter(
              (r) => r.getProductId() === content.productId && r.getStatus() === 'PICKED'
            );

            let remainingToDispatch = content.quantity;

            for (const res of matchingReservations) {
              if (remainingToDispatch <= 0) break;

              // Lock Reservation row
              const lockedRes = await this.repo.findReservationByIdWithLock(res.getId());
              if (!lockedRes) continue;

              const shipQty = Math.min(lockedRes.getPickedQuantity(), remainingToDispatch);
              if (shipQty > 0) {
                lockedRes.ship(shipQty);
                await this.repo.saveReservation(lockedRes);

                // Lock StockItem row
                const stockItem = await this.inventoryRepo.findByProductAndLocationWithLock(
                  content.productId,
                  lockedRes.getLocationId()
                );

                if (!stockItem) {
                  throw new Error(
                    `Stock item not found for product: ${content.productId} at location: ${lockedRes.getLocationId()}`
                  );
                }

                // Deduct stock quantity
                stockItem.deduct(shipQty);
                await this.inventoryRepo.save(stockItem);

                // Record Ledger Entry
                const ledgerEntry = InventoryLedgerEntry.create({
                  id: this.uuidGenerator.generate(),
                  transactionTime: new Date(),
                  productId: content.productId,
                  sourceLocationId: lockedRes.getLocationId(),
                  quantity: shipQty,
                  adjustmentReason: 'DISPATCH',
                  userId: this.currentUser.getId(),
                });
                await this.inventoryRepo.saveLedgerEntry(ledgerEntry);

                remainingToDispatch -= shipQty;

                // Emit event
                await this.eventPublisher.publish({
                  eventName: 'StockReserved', // Transitioning reservation status
                  occurredAt: new Date(),
                  payload: {
                    reservationId: lockedRes.getId(),
                    status: 'SHIPPED',
                  },
                });
              }
            }
          }
        }

        // Update Shipment status and metadata
        shipment.dispatch({
          carrier: input.carrier,
          trackingNumber: input.trackingNumber,
          vehicleNumber: input.vehicleNumber,
          driverName: input.driverName,
          dispatchGate: input.dispatchGate,
        });

        await this.repo.saveShipment(shipment);

        // Emit final Event
        await this.eventPublisher.publish({
          eventName: 'ShipmentDispatched',
          occurredAt: shipment.getDispatchTime() || new Date(),
          payload: {
            shipmentId: shipment.getId(),
            shipmentNumber: shipment.getShipmentNumber(),
            carrier: shipment.getCarrier(),
            trackingNumber: shipment.getTrackingNumber(),
          },
        });

        return Result.ok<DispatchShipmentResponseDTO>({
          shipmentId: shipment.getId(),
          status: shipment.getStatus(),
          dispatchedAt: (shipment.getDispatchTime() || new Date()).toISOString(),
        });
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
