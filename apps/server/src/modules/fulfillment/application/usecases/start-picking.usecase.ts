import { Result } from '../../../../core/application/result.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { IFulfillmentRepository } from '../../domain/repositories/fulfillment.repository.interface.js';

export class StartPickingUseCase {
  constructor(
    private readonly repo: IFulfillmentRepository,
    private readonly eventPublisher: IEventPublisher,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(id: string): Promise<Result<void>> {
    const pickList = await this.repo.findPickListById(id);
    if (!pickList) {
      return Result.notFound(new Error(`Pick list with ID: ${id} not found.`));
    }

    try {
      pickList.startPicking(this.currentUser.getId());
      await this.repo.savePickList(pickList);

      await this.eventPublisher.publish({
        eventName: 'PickingStarted',
        occurredAt: new Date(),
        payload: {
          pickListId: pickList.getId(),
          operatorId: this.currentUser.getId(),
        },
      });

      return Result.ok<void>(undefined);
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
