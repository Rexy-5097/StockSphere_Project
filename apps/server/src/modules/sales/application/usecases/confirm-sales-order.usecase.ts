import { Result } from '../../../../core/application/result.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { SalesOrchestrationService } from '../../domain/services/sales-orchestration.service.js';

export class ConfirmSalesOrderUseCase {
  constructor(
    private readonly service: SalesOrchestrationService,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(id: string): Promise<Result<void>> {
    try {
      await this.service.confirmOrder(id, this.currentUser.getId());
      return Result.ok<void>(undefined);
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
