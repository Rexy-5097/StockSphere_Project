import { Result } from '../../../../core/application/result.js';
import { IProductRepository } from '../../domain/repositories/product.repository.interface.js';
import { CategoryResponseDTO } from '../dtos/category.dto.js';

export class ListCategoriesUseCase {
  constructor(private readonly productRepo: IProductRepository) {}

  public async execute(): Promise<Result<CategoryResponseDTO[]>> {
    const categoriesList = await this.productRepo.findAllCategories();
    return Result.ok<CategoryResponseDTO[]>(
      categoriesList.map((cat) => ({
        id: cat.getId(),
        name: cat.getName(),
        description: cat.getDescription(),
        parentId: cat.getParentId(),
      }))
    );
  }
}
