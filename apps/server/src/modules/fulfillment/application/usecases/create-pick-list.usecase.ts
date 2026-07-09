import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { IFulfillmentRepository } from '../../domain/repositories/fulfillment.repository.interface.js';
import { WarehouseExecutionService } from '../../domain/services/warehouse-execution.service.js';
import { CreatePickListInputDTO, PickListResponseDTO } from '../dtos/picking.dto.js';

export class CreatePickListUseCase {
  constructor(
    private readonly repo: IFulfillmentRepository,
    private readonly executionService: WarehouseExecutionService,
    private readonly txManager: ITransactionManager,
    private readonly eventPublisher: IEventPublisher,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(input: CreatePickListInputDTO): Promise<Result<PickListResponseDTO>> {
    try {
      return await this.txManager.execute(async () => {
        const pickList = await this.executionService.executePickingOrchestration({
          warehouseId: input.warehouseId,
          strategy: input.strategy,
          lines: input.lines,
          currentCoordinates: input.currentCoordinates,
          reservedBy: this.currentUser.getId(),
        });

        await this.repo.savePickList(pickList);

        // Publish event
        await this.eventPublisher.publish({
          eventName: 'PickListCreated',
          occurredAt: pickList.getCreatedAt(),
          payload: {
            pickListId: pickList.getId(),
            pickListNumber: pickList.getPickListNumber(),
            warehouseId: pickList.getWarehouseId(),
            tasksCount: pickList.getTasks().length,
          },
        });

        // Publish StockReserved for each task
        for (const task of pickList.getTasks()) {
          await this.eventPublisher.publish({
            eventName: 'StockReserved',
            occurredAt: new Date(),
            payload: {
              reservationId: task.getReservationId(),
              productId: task.getProductId(),
              locationId: task.getSourceLocationId(),
              quantity: task.getQuantity(),
            },
          });
        }

        const mappedTasks = pickList.getTasks().map((t) => ({
          id: t.getId(),
          productId: t.getProductId(),
          sourceLocationId: t.getSourceLocationId(),
          quantity: t.getQuantity(),
          quantityPicked: t.getQuantityPicked(),
          status: t.getStatus(),
          lotNumber: t.getLotNumber(),
          reservationId: t.getReservationId(),
          assignedTo: t.getAssignedTo(),
          startedAt: t.getStartedAt()?.toISOString(),
          completedAt: t.getCompletedAt()?.toISOString(),
          duration: t.getDuration(),
        }));

        return Result.ok<PickListResponseDTO>({
          id: pickList.getId(),
          pickListNumber: pickList.getPickListNumber(),
          status: pickList.getStatus(),
          warehouseId: pickList.getWarehouseId(),
          strategy: pickList.getStrategy(),
          tasks: mappedTasks,
          createdAt: pickList.getCreatedAt().toISOString(),
          updatedAt: pickList.getUpdatedAt().toISOString(),
        });
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
