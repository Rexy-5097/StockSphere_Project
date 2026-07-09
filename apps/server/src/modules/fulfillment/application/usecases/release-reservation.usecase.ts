import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { IFulfillmentRepository } from '../../domain/repositories/fulfillment.repository.interface.js';

export class ReleaseReservationUseCase {
  constructor(
    private readonly repo: IFulfillmentRepository,
    private readonly txManager: ITransactionManager,
    private readonly eventPublisher: IEventPublisher
  ) {}

  public async execute(id: string): Promise<Result<void>> {
    try {
      return await this.txManager.execute(async () => {
        const reservation = await this.repo.findReservationByIdWithLock(id);
        if (!reservation) {
          return Result.notFound(new Error(`Reservation with ID: ${id} not found.`));
        }

        reservation.release();
        await this.repo.saveReservation(reservation);

        // Emit event
        await this.eventPublisher.publish({
          eventName: 'ReservationReleased',
          occurredAt: new Date(),
          payload: {
            reservationId: reservation.getId(),
            productId: reservation.getProductId(),
          },
        });

        return Result.ok<void>(undefined);
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
