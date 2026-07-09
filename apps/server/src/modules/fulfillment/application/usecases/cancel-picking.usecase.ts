import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { IFulfillmentRepository } from '../../domain/repositories/fulfillment.repository.interface.js';

export class CancelPickingUseCase {
  constructor(
    private readonly repo: IFulfillmentRepository,
    private readonly txManager: ITransactionManager,
    private readonly eventPublisher: IEventPublisher
  ) {}

  public async execute(id: string): Promise<Result<void>> {
    try {
      return await this.txManager.execute(async () => {
        const pickList = await this.repo.findPickListByIdWithLock(id);
        if (!pickList) {
          return Result.notFound(new Error(`Pick list with ID: ${id} not found.`));
        }

        pickList.cancel();

        for (const task of pickList.getTasks()) {
          const reservation = await this.repo.findReservationByIdWithLock(task.getReservationId());
          if (reservation) {
            reservation.release();
            await this.repo.saveReservation(reservation);

            await this.eventPublisher.publish({
              eventName: 'ReservationReleased',
              occurredAt: new Date(),
              payload: {
                reservationId: reservation.getId(),
                productId: reservation.getProductId(),
              },
            });
          }
        }

        await this.repo.savePickList(pickList);
        return Result.ok<void>(undefined);
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
