import { Product } from '../../domain/entities/product.entity.js';
import { Category } from '../../domain/entities/category.entity.js';
import { SKU } from '../../domain/value-objects/sku.js';

export class ProductMapper {
  public static toDomainProduct(dbProduct: {
    id: string;
    categoryId: string;
    sku: string;
    name: string;
    uom: string;
    unitVolume: string | number;
    unitWeight: string | number;
  }): Product {
    return Product.create({
      id: dbProduct.id,
      categoryId: dbProduct.categoryId,
      sku: SKU.from(dbProduct.sku),
      name: dbProduct.name,
      uom: dbProduct.uom,
      unitVolume: Number(dbProduct.unitVolume),
      unitWeight: Number(dbProduct.unitWeight),
    });
  }

  public static toDomainCategory(dbCategory: {
    id: string;
    name: string;
    description?: string | null;
    parentId?: string | null;
  }): Category {
    return Category.create({
      id: dbCategory.id,
      name: dbCategory.name,
      description: dbCategory.description || undefined,
      parentId: dbCategory.parentId || undefined,
    });
  }
}
