import { Product } from '../entities/product.entity.js';
import { Category } from '../entities/category.entity.js';

export interface IProductRepository {
  findById(id: string): Promise<Product | null>;
  findBySku(sku: string): Promise<Product | null>;
  save(product: Product): Promise<void>;
  delete(id: string): Promise<void>;
  findCategoryById(id: string): Promise<Category | null>;
  saveCategory(category: Category): Promise<void>;
  deleteCategory(id: string): Promise<void>;
  findAllCategories(): Promise<Category[]>;
  findAllProducts(params: {
    search?: string;
    categoryId?: string;
    limit: number;
    offset: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<{ products: Product[]; totalCount: number }>;
  findProductsByCursor(params: {
    cursor?: string;
    limit: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<{ products: Product[]; nextCursor?: string }>;
}
