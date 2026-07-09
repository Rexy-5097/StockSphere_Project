import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { CancelPickingUseCase } from '../../../fulfillment/application/usecases/cancel-picking.usecase.js';

export class CancelSalesOrderUseCase {
  constructor(
    private readonly repo: ISalesRepository,
    private readonly cancelPickingUC: CancelPickingUseCase,
    private readonly txManager: ITransactionManager,
    private readonly eventPublisher: IEventPublisher,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(salesOrderId: string): Promise<Result<void>> {
    try {
      return await this.txManager.execute(async () => {
        // 1. Lock SalesOrder row
        const order = await this.repo.findOrderByIdWithLock(salesOrderId);
        if (!order) {
          return Result.notFound(new Error(`Sales order with ID: ${salesOrderId} not found.`));
        }

        // 2. Load and cancel linked allocations and WES pick lists
        const allocations = await this.repo.findAllocationsByOrderId(order.getId());
        const pickListIds = Array.from(
          new Set(allocations.map((a) => a.getPickListId()).filter(Boolean))
        );

        for (const pickListId of pickListIds) {
          await this.cancelPickingUC.execute(pickListId!);
        }

        // Clean allocations
        await this.repo.deleteAllocationsForOrder(order.getId());

        // 3. Update order status
        order.cancel();
        await this.repo.saveOrder(order);

        // Save history and emit event
        await this.repo.saveHistory(
          order.getId(),
          'CANCELLED',
          this.currentUser.getId(),
          'Order cancelled and WES allocations released.'
        );

        await this.eventPublisher.publish({
          eventName: 'SalesOrderCancelled',
          occurredAt: new Date(),
          payload: {
            salesOrderId: order.getId(),
            orderNumber: order.getOrderNumber(),
          },
        });

        return Result.ok<void>(undefined);
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
