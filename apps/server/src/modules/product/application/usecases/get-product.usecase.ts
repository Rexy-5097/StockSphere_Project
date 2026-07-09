import { Result } from '../../../../core/application/result.js';
import { IProductRepository } from '../../domain/repositories/product.repository.interface.js';
import { ProductResponseDTO } from '../dtos/product-response.dto.js';

export class GetProductUseCase {
  constructor(private readonly productRepo: IProductRepository) {}

  public async execute(idOrSku: string): Promise<Result<ProductResponseDTO>> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSku);
    let product = null;

    if (isUuid) {
      product = await this.productRepo.findById(idOrSku);
    }

    if (!product) {
      product = await this.productRepo.findBySku(idOrSku);
    }

    if (!product) {
      return Result.notFound(new Error(`Product ID/SKU: ${idOrSku} not found.`));
    }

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
  }
}
