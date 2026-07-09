import { Result } from '../../../../core/application/result.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';
import { PurchaseDomainException } from '../../domain/exceptions/purchase-domain.exception.js';

export class CancelPurchaseOrderUseCase {
  constructor(private readonly purchaseRepo: IPurchaseRepository) {}

  public async execute(id: string, remarks?: string): Promise<Result<void>> {
    try {
      const po = await this.purchaseRepo.findById(id);
      if (!po) {
        return Result.notFound(new Error(`Purchase Order with ID: ${id} not found.`));
      }

      po.transitionTo('CANCELLED', remarks || 'Purchase order cancelled.');
      await this.purchaseRepo.save(po);

      return Result.ok<void>(undefined);
    } catch (error) {
      if (error instanceof PurchaseDomainException) {
        return Result.validation(error);
      }
      throw error;
    }
  }
}
