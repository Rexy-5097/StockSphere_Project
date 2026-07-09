import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { IFulfillmentRepository } from '../../domain/repositories/fulfillment.repository.interface.js';

export interface CompletePickingInputDTO {
  pickListId: string;
  picks: { taskId: string; quantityPicked: number }[];
}

export class CompletePickingUseCase {
  constructor(
    private readonly repo: IFulfillmentRepository,
    private readonly txManager: ITransactionManager,
    private readonly eventPublisher: IEventPublisher
  ) {}

  public async execute(input: CompletePickingInputDTO): Promise<Result<void>> {
    try {
      return await this.txManager.execute(async () => {
        // Lock Pick List and Tasks
        const pickList = await this.repo.findPickListByIdWithLock(input.pickListId);
        if (!pickList) {
          return Result.notFound(new Error(`Pick list with ID: ${input.pickListId} not found.`));
        }

        for (const pick of input.picks) {
          const task = pickList.getTask(pick.taskId);
          if (!task) {
            return Result.notFound(
              new Error(`Pick task with ID: ${pick.taskId} not found in pick list.`)
            );
          }

          // Lock Reservation
          const reservation = await this.repo.findReservationByIdWithLock(task.getReservationId());
          if (!reservation) {
            return Result.notFound(
              new Error(`Reservation with ID: ${task.getReservationId()} not found.`)
            );
          }

          task.complete(pick.quantityPicked);
          reservation.recordPick(pick.quantityPicked);

          await this.repo.saveReservation(reservation);
        }

        pickList.completePicking();
        await this.repo.savePickList(pickList);

        // Publish event
        await this.eventPublisher.publish({
          eventName: 'PickingCompleted',
          occurredAt: new Date(),
          payload: {
            pickListId: pickList.getId(),
            tasksCount: pickList.getTasks().length,
          },
        });

        return Result.ok<void>(undefined);
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
