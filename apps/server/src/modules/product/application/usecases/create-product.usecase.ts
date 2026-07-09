import { Result } from '../../../../core/application/result.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IProductRepository } from '../../domain/repositories/product.repository.interface.js';
import { Product } from '../../domain/entities/product.entity.js';
import { SKU } from '../../domain/value-objects/sku.js';
import { ProductDomainException } from '../../domain/exceptions/product-domain.exception.js';
import { CreateProductInputDTO, CreateProductOutputDTO } from '../dtos/create-product.dto.js';

export class CreateProductUseCase {
  constructor(
    private readonly productRepo: IProductRepository,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async execute(input: CreateProductInputDTO): Promise<Result<CreateProductOutputDTO>> {
    try {
      // 1. Verify Category Exists
      const category = await this.productRepo.findCategoryById(input.categoryId);
      if (!category) {
        return Result.notFound(new Error(`Category with ID: ${input.categoryId} was not found.`));
      }

      // 2. Validate SKU Unique constraint
      const existingProduct = await this.productRepo.findBySku(input.sku);
      if (existingProduct) {
        return Result.conflict(new Error(`Product with SKU: ${input.sku} already exists.`));
      }

      // 3. Create domain entities (Value object validation executes here)
      const skuVal = SKU.from(input.sku);
      const newId = this.uuidGenerator.generate();

      const product = Product.create({
        id: newId,
        categoryId: input.categoryId,
        sku: skuVal,
        name: input.name,
        uom: input.uom,
        unitVolume: input.unitVolume,
        unitWeight: input.unitWeight,
      });

      await this.productRepo.save(product);

      return Result.ok<CreateProductOutputDTO>({
        id: product.getId(),
        categoryId: product.getCategoryId(),
        sku: product.getSku().getValue(),
        name: product.getName(),
        uom: product.getUom(),
        unitVolume: product.getUnitVolume(),
        unitWeight: product.getUnitWeight(),
      });
    } catch (error) {
      if (error instanceof ProductDomainException) {
        return Result.validation(error);
      }
      throw error;
    }
  }
}
