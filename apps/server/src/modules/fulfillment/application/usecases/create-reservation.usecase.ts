import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { IFulfillmentRepository } from '../../domain/repositories/fulfillment.repository.interface.js';
import { PickStrategyFactory } from '../../domain/strategies/pick-strategy.factory.js';
import { StockReservation } from '../../domain/entities/stock-reservation.entity.js';
import { CreateReservationInputDTO, ReservationResponseDTO } from '../dtos/reservation.dto.js';

export class CreateReservationUseCase {
  constructor(
    private readonly repo: IFulfillmentRepository,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator,
    private readonly eventPublisher: IEventPublisher,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(
    input: CreateReservationInputDTO
  ): Promise<Result<ReservationResponseDTO[]>> {
    try {
      return await this.txManager.execute(async () => {
        // Lock and fetch available stock for product
        const availableStock = await this.repo.getAvailableStockForProductWithLock(input.productId);

        // Fallback strategy: FIFO
        const strategy = PickStrategyFactory.getStrategy('FIFO');

        const allocations = await strategy.selectBins({
          productId: input.productId,
          quantity: input.quantity,
          availableStock,
        });

        const expiresInMinutes = input.expiresInMinutes || 60;
        const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000);

        const reservationsList: StockReservation[] = [];

        for (const alloc of allocations) {
          const resId = this.uuidGenerator.generate();
          const reservation = StockReservation.create({
            id: resId,
            stockItemId: alloc.stockItemId,
            productId: input.productId,
            locationId: alloc.locationId,
            reservedQuantity: alloc.quantityToAllocate,
            pickedQuantity: 0,
            remainingQuantity: alloc.quantityToAllocate,
            orderId: input.orderId,
            reservedBy: this.currentUser.getId(),
            reservedAt: new Date(),
            expiresAt,
            status: 'RESERVED',
          });

          await this.repo.saveReservation(reservation);
          reservationsList.push(reservation);

          // Emit event
          await this.eventPublisher.publish({
            eventName: 'StockReserved',
            occurredAt: new Date(),
            payload: {
              reservationId: reservation.getId(),
              productId: reservation.getProductId(),
              locationId: reservation.getLocationId(),
              quantity: reservation.getReservedQuantity(),
            },
          });
        }

        const response = reservationsList.map((r) => ({
          id: r.getId(),
          stockItemId: r.getStockItemId(),
          productId: r.getProductId(),
          locationId: r.getLocationId(),
          reservedQuantity: r.getReservedQuantity(),
          pickedQuantity: r.getPickedQuantity(),
          remainingQuantity: r.getRemainingQuantity(),
          orderId: r.getOrderId(),
          pickListId: r.getPickListId(),
          reservedBy: r.getReservedBy(),
          reservedAt: r.getReservedAt().toISOString(),
          expiresAt: r.getExpiresAt().toISOString(),
          status: r.getStatus(),
        }));

        return Result.ok<ReservationResponseDTO[]>(response);
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
