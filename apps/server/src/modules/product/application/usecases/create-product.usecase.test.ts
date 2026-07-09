import { describe, it, expect, vi } from 'vitest';
import { CreateProductUseCase } from './create-product.usecase.js';
import { IProductRepository } from '../../domain/repositories/product.repository.interface.js';
import { Category } from '../../domain/entities/category.entity.js';
import { Product } from '../../domain/entities/product.entity.js';
import { SKU } from '../../domain/value-objects/sku.js';
import { MockUUIDGenerator } from '../../../../core/application/mocks.js';

describe('CreateProductUseCase Unit Tests', () => {
  it('should successfully register a valid catalog product', async () => {
    const mockCategory = Category.create({ id: 'cat-1', name: 'Foods' });
    const mockRepo: IProductRepository = {
      findById: vi.fn(),
      findBySku: vi.fn().mockResolvedValue(null),
      save: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn(),
      findCategoryById: vi.fn().mockResolvedValue(mockCategory),
      saveCategory: vi.fn(),
      deleteCategory: vi.fn(),
      findAllCategories: vi.fn(),
      findAllProducts: vi.fn(),
      findProductsByCursor: vi.fn(),
    };

    const useCase = new CreateProductUseCase(mockRepo, new MockUUIDGenerator('prod'));
    const result = await useCase.execute({
      categoryId: 'cat-1',
      sku: 'PROD-OAT-MILK',
      name: 'Oatly Barista 1L',
      uom: 'EACH',
      unitVolume: 0.0015,
      unitWeight: 1.05,
    });

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue().sku).toBe('PROD-OAT-MILK');
    expect(result.getValue().id).toBe('prod-1');
  });

  it('should return NotFound error if target category does not exist', async () => {
    const mockRepo: IProductRepository = {
      findById: vi.fn(),
      findBySku: vi.fn(),
      save: vi.fn(),
      delete: vi.fn(),
      findCategoryById: vi.fn().mockResolvedValue(null),
      saveCategory: vi.fn(),
      deleteCategory: vi.fn(),
      findAllCategories: vi.fn(),
      findAllProducts: vi.fn(),
      findProductsByCursor: vi.fn(),
    };

    const useCase = new CreateProductUseCase(mockRepo, new MockUUIDGenerator());
    const result = await useCase.execute({
      categoryId: 'cat-invalid',
      sku: 'PROD-OAT-MILK',
      name: 'Oat Milk',
      uom: 'EACH',
      unitVolume: 0.0015,
      unitWeight: 1.05,
    });

    expect(result.isFailure()).toBe(true);
    expect(result.getType()).toBe('NOT_FOUND');
  });

  it('should return Conflict error if product SKU already registered', async () => {
    const mockCategory = Category.create({ id: 'cat-1', name: 'Foods' });
    const existingProduct = Product.create({
      id: 'prod-existing',
      categoryId: 'cat-1',
      sku: SKU.from('PROD-OAT-MILK'),
      name: 'Existing Oat Milk',
      uom: 'EACH',
      unitVolume: 0.0015,
      unitWeight: 1.05,
    });
    const mockRepo: IProductRepository = {
      findById: vi.fn(),
      findBySku: vi.fn().mockResolvedValue(existingProduct),
      save: vi.fn(),
      delete: vi.fn(),
      findCategoryById: vi.fn().mockResolvedValue(mockCategory),
      saveCategory: vi.fn(),
      deleteCategory: vi.fn(),
      findAllCategories: vi.fn(),
      findAllProducts: vi.fn(),
      findProductsByCursor: vi.fn(),
    };

    const useCase = new CreateProductUseCase(mockRepo, new MockUUIDGenerator());
    const result = await useCase.execute({
      categoryId: 'cat-1',
      sku: 'PROD-OAT-MILK',
      name: 'Oat Milk',
      uom: 'EACH',
      unitVolume: 0.0015,
      unitWeight: 1.05,
    });

    expect(result.isFailure()).toBe(true);
    expect(result.getType()).toBe('CONFLICT');
  });
});
