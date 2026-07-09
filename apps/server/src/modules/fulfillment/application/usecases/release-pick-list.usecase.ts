import { Result } from '../../../../core/application/result.js';
import { IFulfillmentRepository } from '../../domain/repositories/fulfillment.repository.interface.js';

export class ReleasePickListUseCase {
  constructor(private readonly repo: IFulfillmentRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const pickList = await this.repo.findPickListById(id);
    if (!pickList) {
      return Result.notFound(new Error(`Pick list with ID: ${id} not found.`));
    }

    try {
      pickList.release();
      await this.repo.savePickList(pickList);
      return Result.ok<void>(undefined);
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
