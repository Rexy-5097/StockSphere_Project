import { Result } from '../../../../core/application/result.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';

export class DeleteSupplierUseCase {
  constructor(private readonly purchaseRepo: IPurchaseRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const supplier = await this.purchaseRepo.findSupplierById(id);
    if (!supplier) {
      return Result.notFound(new Error(`Supplier with ID: ${id} not found.`));
    }

    // Soft delete the supplier
    await this.purchaseRepo.deleteSupplier(id);
    return Result.ok<void>(undefined);
  }
}
