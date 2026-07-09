import { Result } from '../../../../core/application/result.js';
import { IProductRepository } from '../../domain/repositories/product.repository.interface.js';

export class DeleteCategoryUseCase {
  constructor(private readonly productRepo: IProductRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const category = await this.productRepo.findCategoryById(id);
    if (!category) {
      return Result.notFound(new Error(`Category ID: ${id} not found.`));
    }

    // Check if any products use this classification to prevent restrict error
    const productsRes = await this.productRepo.findAllProducts({
      categoryId: id,
      limit: 1,
      offset: 0,
    });

    if (productsRes.totalCount > 0) {
      return Result.conflict(
        new Error(`Cannot delete Category ID: ${id} because it is referenced by active products.`)
      );
    }

    await this.productRepo.deleteCategory(id);
    return Result.ok<void>(undefined);
  }
}
