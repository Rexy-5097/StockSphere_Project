import { eq, and, or, ilike, asc, desc, gt, lt, sql } from 'drizzle-orm';
import { IProductRepository } from '../../domain/repositories/product.repository.interface.js';
import { Product } from '../../domain/entities/product.entity.js';
import { Category } from '../../domain/entities/category.entity.js';
import { db } from '../../../../core/database/db.js';
import { getClient } from '../../../../core/database/transaction-context.js';
import { products, categories } from './product.schema.js';
import { ProductMapper } from './product.mapper.js';
import { MeasurePerformance } from '../../../../core/http/metrics.js';
import { mapDatabaseException } from '../../../../core/database/database-exception.mapper.js';

export class ProductRepositoryAdapter implements IProductRepository {
  @MeasurePerformance()
  public async findById(id: string): Promise<Product | null> {
    try {
      const client = getClient(db);
      const [dbProd] = await client.select().from(products).where(eq(products.id, id));
      if (!dbProd) return null;
      return ProductMapper.toDomainProduct(dbProd);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findBySku(sku: string): Promise<Product | null> {
    try {
      const client = getClient(db);
      const [dbProd] = await client.select().from(products).where(eq(products.sku, sku));
      if (!dbProd) return null;
      return ProductMapper.toDomainProduct(dbProd);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async save(product: Product): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(products)
        .values({
          id: product.getId(),
          categoryId: product.getCategoryId(),
          sku: product.getSku().getValue(),
          name: product.getName(),
          uom: product.getUom(),
          unitVolume: String(product.getUnitVolume()),
          unitWeight: String(product.getUnitWeight()),
        })
        .onConflictDoUpdate({
          target: products.id,
          set: {
            categoryId: product.getCategoryId(),
            sku: product.getSku().getValue(),
            name: product.getName(),
            uom: product.getUom(),
            unitVolume: String(product.getUnitVolume()),
            unitWeight: String(product.getUnitWeight()),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async delete(id: string): Promise<void> {
    try {
      const client = getClient(db);
      await client.delete(products).where(eq(products.id, id));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findCategoryById(id: string): Promise<Category | null> {
    try {
      const client = getClient(db);
      const [dbCat] = await client.select().from(categories).where(eq(categories.id, id));
      if (!dbCat) return null;
      return ProductMapper.toDomainCategory(dbCat);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async saveCategory(category: Category): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(categories)
        .values({
          id: category.getId(),
          name: category.getName(),
          description: category.getDescription() || null,
          parentId: category.getParentId() || null,
        })
        .onConflictDoUpdate({
          target: categories.id,
          set: {
            name: category.getName(),
            description: category.getDescription() || null,
            parentId: category.getParentId() || null,
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async deleteCategory(id: string): Promise<void> {
    try {
      const client = getClient(db);
      await client.delete(categories).where(eq(categories.id, id));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findAllCategories(): Promise<Category[]> {
    try {
      const client = getClient(db);
      const dbCats = await client.select().from(categories);
      return dbCats.map((c) => ProductMapper.toDomainCategory(c));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findAllProducts(params: {
    search?: string;
    categoryId?: string;
    limit: number;
    offset: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<{ products: Product[]; totalCount: number }> {
    try {
      const client = getClient(db);
      const conditions = [];

      if (params.search) {
        conditions.push(
          or(ilike(products.name, `%${params.search}%`), ilike(products.sku, `%${params.search}%`))
        );
      }

      if (params.categoryId) {
        conditions.push(eq(products.categoryId, params.categoryId));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      // Fetch Total Count
      const [countResult] = await client
        .select({ count: sql<number>`count(*)::int` })
        .from(products)
        .where(whereClause);

      let orderByField = products.name;
      if (params.sortBy === 'sku') orderByField = products.sku as unknown as typeof products.name;
      if (params.sortBy === 'created_at')
        orderByField = products.createdAt as unknown as typeof products.name;

      const orderFn = params.sortOrder === 'desc' ? desc : asc;

      // Fetch Paginated Rows
      const dbProds = await client
        .select()
        .from(products)
        .where(whereClause)
        .orderBy(orderFn(orderByField))
        .limit(params.limit)
        .offset(params.offset);

      return {
        products: dbProds.map((p) => ProductMapper.toDomainProduct(p)),
        totalCount: countResult?.count || 0,
      };
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findProductsByCursor(params: {
    cursor?: string;
    limit: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Promise<{ products: Product[]; nextCursor?: string }> {
    try {
      const client = getClient(db);
      const conditions = [];

      const isDesc = params.sortOrder === 'desc';
      const cursorComp = isDesc ? lt : gt;

      if (params.cursor) {
        conditions.push(cursorComp(products.id, params.cursor));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      const orderFn = isDesc ? desc : asc;

      // Fetch limit + 1 to check if there is a next page
      const dbProds = await client
        .select()
        .from(products)
        .where(whereClause)
        .orderBy(orderFn(products.id))
        .limit(params.limit + 1);

      const hasNext = dbProds.length > params.limit;
      const sliced = hasNext ? dbProds.slice(0, params.limit) : dbProds;
      const nextCursor = hasNext && sliced.length > 0 ? sliced[sliced.length - 1].id : undefined;

      return {
        products: sliced.map((p) => ProductMapper.toDomainProduct(p)),
        nextCursor,
      };
    } catch (error) {
      mapDatabaseException(error);
    }
  }
}
