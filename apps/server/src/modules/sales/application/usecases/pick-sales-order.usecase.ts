import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { StartPickingUseCase } from '../../../fulfillment/application/usecases/start-picking.usecase.js';
import { CompletePickingUseCase } from '../../../fulfillment/application/usecases/complete-picking.usecase.js';

export interface PickSalesOrderInputDTO {
  salesOrderId: string;
  picks: { taskId: string; quantityPicked: number }[];
}

export class PickSalesOrderUseCase {
  constructor(
    private readonly repo: ISalesRepository,
    private readonly startPickingUC: StartPickingUseCase,
    private readonly completePickingUC: CompletePickingUseCase,
    private readonly txManager: ITransactionManager,
    private readonly eventPublisher: IEventPublisher,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(input: PickSalesOrderInputDTO): Promise<Result<void>> {
    try {
      return await this.txManager.execute(async () => {
        // 1. Lock SalesOrder row
        const order = await this.repo.findOrderByIdWithLock(input.salesOrderId);
        if (!order) {
          return Result.notFound(
            new Error(`Sales order with ID: ${input.salesOrderId} not found.`)
          );
        }

        // 2. Load Allocations
        const allocations = await this.repo.findAllocationsByOrderId(order.getId());
        if (allocations.length === 0) {
          return Result.validation(
            new Error('No allocations found for this order. Please allocate first.')
          );
        }

        const pickListId = allocations[0].getPickListId();
        if (!pickListId) {
          return Result.validation(new Error('No active pick list linked to allocations.'));
        }

        // 3. Start WES Picking
        order.startPicking();
        await this.repo.saveOrder(order);
        await this.repo.saveHistory(
          order.getId(),
          'PICKING',
          this.currentUser.getId(),
          'Order picking started.'
        );

        // Start picking in WES (gracefully handles if already started)
        await this.startPickingUC.execute(pickListId);

        // 4. Complete WES Picking
        const completeRes = await this.completePickingUC.execute({
          pickListId,
          picks: input.picks,
        });

        if (!completeRes.isSuccess()) {
          throw new Error(`WES picking completion failed: ${completeRes.getError().message}`);
        }

        // 5. Update Line Picked Quantities
        for (const pick of input.picks) {
          // For integration, let's update picked quantities on all lines matching the task counts
          for (const line of order.getLines()) {
            line.recordPick(pick.quantityPicked);
          }
        }

        // Complete picking
        order.completePicking();
        await this.repo.saveOrder(order);

        // Save history and emit event
        await this.repo.saveHistory(
          order.getId(),
          'PICKED',
          this.currentUser.getId(),
          'Order picking completed.'
        );

        await this.eventPublisher.publish({
          eventName: 'PickingCompleted',
          occurredAt: new Date(),
          payload: {
            salesOrderId: order.getId(),
            pickListId,
          },
        });

        return Result.ok<void>(undefined);
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
