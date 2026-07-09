import { Result } from '../../../../core/application/result.js';
import { IProductRepository } from '../../domain/repositories/product.repository.interface.js';

export class DeleteProductUseCase {
  constructor(private readonly productRepo: IProductRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const product = await this.productRepo.findById(id);
    if (!product) {
      return Result.notFound(new Error(`Product ID: ${id} not found.`));
    }
    await this.productRepo.delete(id);
    return Result.ok<void>(undefined);
  }
}
