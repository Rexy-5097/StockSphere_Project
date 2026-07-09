import { describe, it, expect, vi } from 'vitest';
import { StockInUseCase } from './stock-in.usecase.js';
import { StockOutUseCase } from './stock-out.usecase.js';
import { AdjustInventoryUseCase } from './adjust-inventory.usecase.js';
import { CycleCountUseCase } from './cycle-count.usecase.js';
import { IInventoryRepository } from '../../domain/repositories/inventory.repository.interface.js';
import { IWarehouseRepository } from '../../../warehouse/domain/repositories/warehouse.repository.interface.js';
import { IProductRepository } from '../../../product/domain/repositories/product.repository.interface.js';
import { Product } from '../../../product/domain/entities/product.entity.js';
import { SKU } from '../../../product/domain/value-objects/sku.js';
import { Location } from '../../../warehouse/domain/entities/location.entity.js';
import { StockItem } from '../../domain/entities/stock-item.entity.js';
import { MockTransactionManager } from '../../../../core/application/mocks.js';

// ─── Shared Mock Factories ────────────────────────────────────────────────────

function makeInventoryRepo(overrides: Partial<IInventoryRepository> = {}): IInventoryRepository {
  return {
    findById: vi.fn(),
    findByProductAndLocation: vi.fn(),
    findByProductAndLocationWithLock: vi.fn(),
    save: vi.fn().mockResolvedValue(undefined),
    saveLedgerEntry: vi.fn().mockResolvedValue(undefined),
    findLedger: vi.fn(),
    findStockItems: vi.fn(),
    findStockItemsByCursor: vi.fn(),
    findLowStock: vi.fn(),
    findOutOfStock: vi.fn(),
    getDashboardSummary: vi.fn(),
    ...overrides,
  };
}

function makeWarehouseRepo(location: Location | null): IWarehouseRepository {
  return {
    findById: vi.fn(),
    findAll: vi.fn(),
    save: vi.fn(),
    delete: vi.fn(),
    findLocationByCode: vi.fn(),
    findLocationById: vi.fn().mockResolvedValue(location),
    findAllLocations: vi.fn(),
    saveLocation: vi.fn(),
  };
}

function makeProductRepo(product: Product | null): IProductRepository {
  return {
    findById: vi.fn().mockResolvedValue(product),
    findBySku: vi.fn(),
    save: vi.fn(),
    delete: vi.fn(),
    findCategoryById: vi.fn(),
    saveCategory: vi.fn(),
    deleteCategory: vi.fn(),
    findAllCategories: vi.fn(),
    findAllProducts: vi.fn(),
    findProductsByCursor: vi.fn(),
  };
}

// ─── Shared Test Fixtures ─────────────────────────────────────────────────────

const testProduct = Product.create({
  id: 'prod-uuid-1',
  categoryId: 'cat-uuid-1',
  sku: SKU.from('SKU-WIDGET'),
  name: 'Widget',
  uom: 'EACH',
  unitVolume: 0.5,
  unitWeight: 0.2,
});

const testLocation = Location.create({
  id: 'loc-uuid-1',
  zoneId: 'zone-uuid-1',
  code: 'A01-R01-S01-B01',
  maxVolume: 500,
  maxWeight: 5000,
});

// ─── StockInUseCase Tests ─────────────────────────────────────────────────────

describe('StockInUseCase', () => {
  it('should add stock to an existing stock item and write ledger entry', async () => {
    const existingStock = StockItem.create({
      id: 'item-uuid-1',
      locationId: 'loc-uuid-1',
      productId: 'prod-uuid-1',
      quantity: 100,
    });

    const inventoryRepo = makeInventoryRepo({
      findByProductAndLocationWithLock: vi.fn().mockResolvedValue(existingStock),
    });
    const txManager = new MockTransactionManager();

    const useCase = new StockInUseCase(
      inventoryRepo,
      makeWarehouseRepo(testLocation),
      makeProductRepo(testProduct),
      txManager
    );

    const result = await useCase.execute({
      productId: 'prod-uuid-1',
      locationId: 'loc-uuid-1',
      quantity: 50,
    });

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue().quantity).toBe(150);
    expect(inventoryRepo.save).toHaveBeenCalledOnce();
    expect(inventoryRepo.saveLedgerEntry).toHaveBeenCalledOnce();
  });

  it('should create a new stock item when none exists at location', async () => {
    const inventoryRepo = makeInventoryRepo({
      findByProductAndLocationWithLock: vi.fn().mockResolvedValue(null),
    });
    const txManager = new MockTransactionManager();

    const useCase = new StockInUseCase(
      inventoryRepo,
      makeWarehouseRepo(testLocation),
      makeProductRepo(testProduct),
      txManager
    );

    const result = await useCase.execute({
      productId: 'prod-uuid-1',
      locationId: 'loc-uuid-1',
      quantity: 25,
    });

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue().quantity).toBe(25);
    expect(inventoryRepo.save).toHaveBeenCalledOnce();
  });

  it('should return NOT_FOUND when product does not exist', async () => {
    const inventoryRepo = makeInventoryRepo();
    const useCase = new StockInUseCase(
      inventoryRepo,
      makeWarehouseRepo(testLocation),
      makeProductRepo(null),
      new MockTransactionManager()
    );

    const result = await useCase.execute({
      productId: 'nonexistent',
      locationId: 'loc-uuid-1',
      quantity: 10,
    });

    expect(result.isFailure()).toBe(true);
    expect(result.getType()).toBe('NOT_FOUND');
  });

  it('should return NOT_FOUND when location does not exist', async () => {
    const inventoryRepo = makeInventoryRepo();
    const useCase = new StockInUseCase(
      inventoryRepo,
      makeWarehouseRepo(null),
      makeProductRepo(testProduct),
      new MockTransactionManager()
    );

    const result = await useCase.execute({
      productId: 'prod-uuid-1',
      locationId: 'nonexistent',
      quantity: 10,
    });

    expect(result.isFailure()).toBe(true);
    expect(result.getType()).toBe('NOT_FOUND');
  });
});

// ─── StockOutUseCase Tests ────────────────────────────────────────────────────

describe('StockOutUseCase', () => {
  it('should deduct stock and write a DISPATCH ledger entry', async () => {
    const existingStock = StockItem.create({
      id: 'item-uuid-2',
      locationId: 'loc-uuid-1',
      productId: 'prod-uuid-1',
      quantity: 80,
    });

    const inventoryRepo = makeInventoryRepo({
      findByProductAndLocationWithLock: vi.fn().mockResolvedValue(existingStock),
    });
    const txManager = new MockTransactionManager();

    const useCase = new StockOutUseCase(
      inventoryRepo,
      makeWarehouseRepo(testLocation),
      makeProductRepo(testProduct),
      txManager
    );

    const result = await useCase.execute({
      productId: 'prod-uuid-1',
      locationId: 'loc-uuid-1',
      quantity: 30,
    });

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue().quantity).toBe(50);
    expect(inventoryRepo.saveLedgerEntry).toHaveBeenCalledOnce();
  });

  it('should reject stock-out when quantity exceeds available stock', async () => {
    const thinStock = StockItem.create({
      id: 'item-uuid-3',
      locationId: 'loc-uuid-1',
      productId: 'prod-uuid-1',
      quantity: 5,
    });

    const inventoryRepo = makeInventoryRepo({
      findByProductAndLocationWithLock: vi.fn().mockResolvedValue(thinStock),
    });

    const useCase = new StockOutUseCase(
      inventoryRepo,
      makeWarehouseRepo(testLocation),
      makeProductRepo(testProduct),
      new MockTransactionManager()
    );

    const result = await useCase.execute({
      productId: 'prod-uuid-1',
      locationId: 'loc-uuid-1',
      quantity: 100,
    });

    expect(result.isFailure()).toBe(true);
    expect(result.getType()).toBe('VALIDATION');
  });

  it('should return VALIDATION when no stock item exists at location', async () => {
    const inventoryRepo = makeInventoryRepo({
      findByProductAndLocationWithLock: vi.fn().mockResolvedValue(null),
    });

    const useCase = new StockOutUseCase(
      inventoryRepo,
      makeWarehouseRepo(testLocation),
      makeProductRepo(testProduct),
      new MockTransactionManager()
    );

    const result = await useCase.execute({
      productId: 'prod-uuid-1',
      locationId: 'loc-uuid-1',
      quantity: 1,
    });

    expect(result.isFailure()).toBe(true);
    expect(result.getType()).toBe('VALIDATION');
  });
});

// ─── AdjustInventoryUseCase Tests ─────────────────────────────────────────────

describe('AdjustInventoryUseCase', () => {
  it('should increase stock with a positive adjustment', async () => {
    const stock = StockItem.create({
      id: 'item-uuid-4',
      locationId: 'loc-uuid-1',
      productId: 'prod-uuid-1',
      quantity: 40,
    });

    const inventoryRepo = makeInventoryRepo({
      findByProductAndLocationWithLock: vi.fn().mockResolvedValue(stock),
    });

    const useCase = new AdjustInventoryUseCase(
      inventoryRepo,
      makeWarehouseRepo(testLocation),
      makeProductRepo(testProduct),
      new MockTransactionManager()
    );

    const result = await useCase.execute({
      productId: 'prod-uuid-1',
      locationId: 'loc-uuid-1',
      quantity: 10,
      adjustmentReason: 'DAMAGE_RETURN',
    });

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue().quantity).toBe(50);
  });

  it('should decrease stock with a negative adjustment', async () => {
    const stock = StockItem.create({
      id: 'item-uuid-5',
      locationId: 'loc-uuid-1',
      productId: 'prod-uuid-1',
      quantity: 40,
    });

    const inventoryRepo = makeInventoryRepo({
      findByProductAndLocationWithLock: vi.fn().mockResolvedValue(stock),
    });

    const useCase = new AdjustInventoryUseCase(
      inventoryRepo,
      makeWarehouseRepo(testLocation),
      makeProductRepo(testProduct),
      new MockTransactionManager()
    );

    const result = await useCase.execute({
      productId: 'prod-uuid-1',
      locationId: 'loc-uuid-1',
      quantity: -15,
      adjustmentReason: 'SHRINKAGE',
    });

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue().quantity).toBe(25);
  });

  it('should reject zero adjustment', async () => {
    const inventoryRepo = makeInventoryRepo({
      findByProductAndLocationWithLock: vi
        .fn()
        .mockResolvedValue(
          StockItem.create({
            id: 'x',
            locationId: 'loc-uuid-1',
            productId: 'prod-uuid-1',
            quantity: 10,
          })
        ),
    });

    const useCase = new AdjustInventoryUseCase(
      inventoryRepo,
      makeWarehouseRepo(testLocation),
      makeProductRepo(testProduct),
      new MockTransactionManager()
    );

    const result = await useCase.execute({
      productId: 'prod-uuid-1',
      locationId: 'loc-uuid-1',
      quantity: 0,
      adjustmentReason: 'NONE',
    });

    expect(result.isFailure()).toBe(true);
    expect(result.getType()).toBe('VALIDATION');
  });
});

// ─── CycleCountUseCase Tests ──────────────────────────────────────────────────

describe('CycleCountUseCase', () => {
  it('should override stock quantity to physical count and log discrepancy ledger entry', async () => {
    const stock = StockItem.create({
      id: 'item-uuid-6',
      locationId: 'loc-uuid-1',
      productId: 'prod-uuid-1',
      quantity: 60,
    });

    const inventoryRepo = makeInventoryRepo({
      findByProductAndLocationWithLock: vi.fn().mockResolvedValue(stock),
    });

    const useCase = new CycleCountUseCase(
      inventoryRepo,
      makeWarehouseRepo(testLocation),
      makeProductRepo(testProduct),
      new MockTransactionManager()
    );

    const result = await useCase.execute({
      productId: 'prod-uuid-1',
      locationId: 'loc-uuid-1',
      actualQuantity: 55,
    });

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue().quantity).toBe(55);
    // Discrepancy of -5 so a ledger entry must be written
    expect(inventoryRepo.saveLedgerEntry).toHaveBeenCalledOnce();
  });

  it('should NOT write a ledger entry when count matches system quantity exactly', async () => {
    const stock = StockItem.create({
      id: 'item-uuid-7',
      locationId: 'loc-uuid-1',
      productId: 'prod-uuid-1',
      quantity: 100,
    });

    const inventoryRepo = makeInventoryRepo({
      findByProductAndLocationWithLock: vi.fn().mockResolvedValue(stock),
    });

    const useCase = new CycleCountUseCase(
      inventoryRepo,
      makeWarehouseRepo(testLocation),
      makeProductRepo(testProduct),
      new MockTransactionManager()
    );

    const result = await useCase.execute({
      productId: 'prod-uuid-1',
      locationId: 'loc-uuid-1',
      actualQuantity: 100,
    });

    expect(result.isSuccess()).toBe(true);
    expect(inventoryRepo.saveLedgerEntry).not.toHaveBeenCalled();
  });

  it('should set stock to zero on a full shrinkage count', async () => {
    const stock = StockItem.create({
      id: 'item-uuid-8',
      locationId: 'loc-uuid-1',
      productId: 'prod-uuid-1',
      quantity: 30,
    });

    const inventoryRepo = makeInventoryRepo({
      findByProductAndLocationWithLock: vi.fn().mockResolvedValue(stock),
    });

    const useCase = new CycleCountUseCase(
      inventoryRepo,
      makeWarehouseRepo(testLocation),
      makeProductRepo(testProduct),
      new MockTransactionManager()
    );

    const result = await useCase.execute({
      productId: 'prod-uuid-1',
      locationId: 'loc-uuid-1',
      actualQuantity: 0,
    });

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue().quantity).toBe(0);
  });
});
