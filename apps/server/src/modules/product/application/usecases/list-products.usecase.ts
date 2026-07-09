import { Result } from '../../../../core/application/result.js';
import { IProductRepository } from '../../domain/repositories/product.repository.interface.js';
import { ProductResponseDTO } from '../dtos/product-response.dto.js';

export interface ListProductsInputDTO {
  search?: string;
  categoryId?: string;
  page?: number;
  limit: number;
  offset?: number;
  cursor?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  paginationType: 'offset' | 'cursor';
}

export interface PaginatedProductsResponse {
  products: ProductResponseDTO[];
  totalCount?: number;
  nextCursor?: string;
}

export class ListProductsUseCase {
  constructor(private readonly productRepo: IProductRepository) {}

  public async execute(input: ListProductsInputDTO): Promise<Result<PaginatedProductsResponse>> {
    const sortBy = input.sortBy || 'name';
    const sortOrder = input.sortOrder || 'asc';

    if (input.paginationType === 'cursor') {
      const res = await this.productRepo.findProductsByCursor({
        cursor: input.cursor,
        limit: input.limit,
        sortBy,
        sortOrder,
      });

      const items = res.products.map((product) => ({
        id: product.getId(),
        categoryId: product.getCategoryId(),
        sku: product.getSku().getValue(),
        name: product.getName(),
        uom: product.getUom(),
        unitVolume: product.getUnitVolume(),
        unitWeight: product.getUnitWeight(),
        barcode: `BARCODE-${product.getSku().getValue()}`,
        qrCode: `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=sku-${product.getSku().getValue().toLowerCase()}`,
      }));

      return Result.ok<PaginatedProductsResponse>({
        products: items,
        nextCursor: res.nextCursor,
      });
    }

    // Offset pagination fallback
    const offset =
      input.offset !== undefined ? input.offset : ((input.page || 1) - 1) * input.limit;

    const res = await this.productRepo.findAllProducts({
      search: input.search,
      categoryId: input.categoryId,
      limit: input.limit,
      offset,
      sortBy,
      sortOrder,
    });

    const items = res.products.map((product) => ({
      id: product.getId(),
      categoryId: product.getCategoryId(),
      sku: product.getSku().getValue(),
      name: product.getName(),
      uom: product.getUom(),
      unitVolume: product.getUnitVolume(),
      unitWeight: product.getUnitWeight(),
      barcode: `BARCODE-${product.getSku().getValue()}`,
      qrCode: `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=sku-${product.getSku().getValue().toLowerCase()}`,
    }));

    return Result.ok<PaginatedProductsResponse>({
      products: items,
      totalCount: res.totalCount,
    });
  }
}
