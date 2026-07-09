import { Result } from '../../../../core/application/result.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { SalesOrchestrationService } from '../../domain/services/sales-orchestration.service.js';

export interface AllocateSalesOrderInputDTO {
  salesOrderId: string;
  warehouseId: string;
}

export class AllocateSalesOrderUseCase {
  constructor(
    private readonly service: SalesOrchestrationService,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(input: AllocateSalesOrderInputDTO): Promise<Result<void>> {
    try {
      await this.service.allocateInventory(
        input.salesOrderId,
        input.warehouseId,
        this.currentUser.getId()
      );
      return Result.ok<void>(undefined);
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
