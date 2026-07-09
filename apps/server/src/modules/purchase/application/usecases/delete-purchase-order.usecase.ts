import { Result } from '../../../../core/application/result.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';

export class DeletePurchaseOrderUseCase {
  constructor(private readonly purchaseRepo: IPurchaseRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const po = await this.purchaseRepo.findById(id);
    if (!po) {
      return Result.notFound(new Error(`Purchase Order with ID: ${id} not found.`));
    }

    if (po.getStatus() !== 'DRAFT' && po.getStatus() !== 'CANCELLED') {
      return Result.validation(
        new Error('Only DRAFT or CANCELLED purchase orders can be deleted.')
      );
    }

    await this.purchaseRepo.delete(id);
    return Result.ok<void>(undefined);
  }
}
