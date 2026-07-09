import { Result } from '../../../../core/application/result.js';
import { IProductRepository } from '../../domain/repositories/product.repository.interface.js';
import { UpdateCategoryInputDTO, CategoryResponseDTO } from '../dtos/category.dto.js';

export class UpdateCategoryUseCase {
  constructor(private readonly productRepo: IProductRepository) {}

  public async execute(input: UpdateCategoryInputDTO): Promise<Result<CategoryResponseDTO>> {
    const category = await this.productRepo.findCategoryById(input.id);
    if (!category) {
      return Result.notFound(new Error(`Category ID: ${input.id} not found.`));
    }

    if (input.parentId !== undefined) {
      if (input.parentId === input.id) {
        return Result.validation(new Error('A category cannot refer to itself as parent.'));
      }
      if (input.parentId) {
        const parent = await this.productRepo.findCategoryById(input.parentId);
        if (!parent) {
          return Result.notFound(new Error(`Parent Category ID: ${input.parentId} not found.`));
        }
      }
      category.updateParentId(input.parentId || undefined);
    }

    if (input.name !== undefined) {
      category.updateName(input.name);
    }

    if (input.description !== undefined) {
      category.updateDescription(input.description || undefined);
    }

    await this.productRepo.saveCategory(category);

    return Result.ok<CategoryResponseDTO>({
      id: category.getId(),
      name: category.getName(),
      description: category.getDescription(),
      parentId: category.getParentId(),
    });
  }
}
