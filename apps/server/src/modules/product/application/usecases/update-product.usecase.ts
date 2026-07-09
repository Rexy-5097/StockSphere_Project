import { Result } from '../../../../core/application/result.js';
import { IProductRepository } from '../../domain/repositories/product.repository.interface.js';
import { ProductDomainException } from '../../domain/exceptions/product-domain.exception.js';
import { UpdateProductInputDTO } from '../dtos/update-product.dto.js';
import { ProductResponseDTO } from '../dtos/product-response.dto.js';

export class UpdateProductUseCase {
  constructor(private readonly productRepo: IProductRepository) {}

  public async execute(input: UpdateProductInputDTO): Promise<Result<ProductResponseDTO>> {
    try {
      const product = await this.productRepo.findById(input.id);
      if (!product) {
        return Result.notFound(new Error(`Product ID: ${input.id} not found.`));
      }

      if (input.categoryId !== undefined) {
        const category = await this.productRepo.findCategoryById(input.categoryId);
        if (!category) {
          return Result.notFound(new Error(`Category ID: ${input.categoryId} not found.`));
        }
        product.updateCategoryId(input.categoryId);
      }

      if (input.name !== undefined) {
        product.updateName(input.name);
      }

      if (input.uom !== undefined) {
        product.updateUom(input.uom);
      }

      if (input.unitVolume !== undefined || input.unitWeight !== undefined) {
        const volume = input.unitVolume !== undefined ? input.unitVolume : product.getUnitVolume();
        const weight = input.unitWeight !== undefined ? input.unitWeight : product.getUnitWeight();
        product.updateDimensions(volume, weight);
      }

      await this.productRepo.save(product);

      return Result.ok<ProductResponseDTO>({
        id: product.getId(),
        categoryId: product.getCategoryId(),
        sku: product.getSku().getValue(),
        name: product.getName(),
        uom: product.getUom(),
        unitVolume: product.getUnitVolume(),
        unitWeight: product.getUnitWeight(),
        barcode: `BARCODE-${product.getSku().getValue()}`,
        qrCode: `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=sku-${product.getSku().getValue().toLowerCase()}`,
      });
    } catch (error) {
      if (error instanceof ProductDomainException) {
        return Result.validation(error);
      }
      throw error;
    }
  }
}
