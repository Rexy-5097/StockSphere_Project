import { randomUUID } from 'crypto';
import { Result } from '../../../../core/application/result.js';
import { IProductRepository } from '../../domain/repositories/product.repository.interface.js';
import { CreateCategoryInputDTO, CategoryResponseDTO } from '../dtos/category.dto.js';
import { Category } from '../../domain/entities/category.entity.js';

export class CreateCategoryUseCase {
  constructor(private readonly productRepo: IProductRepository) {}

  public async execute(input: CreateCategoryInputDTO): Promise<Result<CategoryResponseDTO>> {
    // 1. Check parent classification exists if parentId is provided
    if (input.parentId) {
      const parent = await this.productRepo.findCategoryById(input.parentId);
      if (!parent) {
        return Result.notFound(new Error(`Parent Category ID: ${input.parentId} not found.`));
      }
    }

    // 2. Generate Category aggregate root
    const category = Category.create({
      id: randomUUID(),
      name: input.name,
      description: input.description,
      parentId: input.parentId,
    });

    await this.productRepo.saveCategory(category);

    return Result.ok<CategoryResponseDTO>({
      id: category.getId(),
      name: category.getName(),
      description: category.getDescription(),
      parentId: category.getParentId(),
    });
  }
}
