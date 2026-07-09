import { describe, it, expect, vi } from 'vitest';
import { TransferInventoryUseCase } from './transfer-inventory.usecase.js';
import { IInventoryRepository } from '../../domain/repositories/inventory.repository.interface.js';
import { IWarehouseRepository } from '../../../warehouse/domain/repositories/warehouse.repository.interface.js';
import { IProductRepository } from '../../../product/domain/repositories/product.repository.interface.js';
import { StockMovementDomainService } from '../../domain/services/stock-movement.domain-service.js';
import { Product } from '../../../product/domain/entities/product.entity.js';
import { SKU } from '../../../product/domain/value-objects/sku.js';
import { Location } from '../../../warehouse/domain/entities/location.entity.js';
import { StockItem } from '../../domain/entities/stock-item.entity.js';
import {
  MockTransactionManager,
  MockUUIDGenerator,
  MockEventPublisher,
  MockCurrentUser,
} from '../../../../core/application/mocks.js';

/** Full mock satisfying the expanded IInventoryRepository */
function makeInventoryRepoMock(
  overrides: Partial<IInventoryRepository> = {}
): IInventoryRepository {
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

function makeWarehouseRepoMock(
  overrides: Partial<IWarehouseRepository> = {}
): IWarehouseRepository {
  return {
    findById: vi.fn(),
    findAll: vi.fn(),
    save: vi.fn(),
    delete: vi.fn(),
    findLocationByCode: vi.fn(),
    findLocationById: vi.fn(),
    findAllLocations: vi.fn(),
    saveLocation: vi.fn(),
    ...overrides,
  };
}

function makeProductRepoMock(overrides: Partial<IProductRepository> = {}): IProductRepository {
  return {
    findById: vi.fn(),
    findBySku: vi.fn(),
    save: vi.fn(),
    delete: vi.fn(),
    findCategoryById: vi.fn(),
    saveCategory: vi.fn(),
    deleteCategory: vi.fn(),
    findAllCategories: vi.fn(),
    findAllProducts: vi.fn(),
    findProductsByCursor: vi.fn(),
    ...overrides,
  };
}

describe('TransferInventoryUseCase Unit Tests', () => {
  it('should transfer inventory successfully inside transactional boundary and publish event', async () => {
    const product = Product.create({
      id: 'prod-1',
      categoryId: 'cat-1',
      sku: SKU.from('PROD-MILK'),
      name: 'Milk',
      uom: 'EACH',
      unitVolume: 0.01,
      unitWeight: 1.0,
    });

    const sourceLoc = Location.create({
      id: 'loc-source',
      zoneId: 'zone-1',
      code: 'A01-R01-S01-B01',
      maxVolume: 100,
      maxWeight: 1000,
    });

    const destLoc = Location.create({
      id: 'loc-dest',
      zoneId: 'zone-2',
      code: 'A01-R01-S01-B02',
      maxVolume: 100,
      maxWeight: 1000,
    });

    const sourceStock = StockItem.create({
      id: 'stock-src',
      locationId: 'loc-source',
      productId: 'prod-1',
      quantity: 50,
    });
    const destStock = StockItem.create({
      id: 'stock-dest',
      locationId: 'loc-dest',
      productId: 'prod-1',
      quantity: 10,
    });

    const mockInventoryRepo = makeInventoryRepoMock({
      findByProductAndLocationWithLock: vi.fn().mockImplementation(async (_prodId, locId) => {
        if (locId === 'loc-source') return sourceStock;
        if (locId === 'loc-dest') return destStock;
        return null;
      }),
    });

    const mockWarehouseRepo = makeWarehouseRepoMock({
      findLocationById: vi.fn().mockImplementation(async (id) => {
        if (id === 'loc-source') return sourceLoc;
        if (id === 'loc-dest') return destLoc;
        return null;
      }),
    });

    const mockProductRepo = makeProductRepoMock({
      findById: vi.fn().mockResolvedValue(product),
    });

    const domainService = new StockMovementDomainService();
    const txManager = new MockTransactionManager();
    const eventPublisher = new MockEventPublisher();

    const useCase = new TransferInventoryUseCase(
      mockInventoryRepo,
      mockWarehouseRepo,
      mockProductRepo,
      domainService,
      txManager,
      eventPublisher,
      new MockUUIDGenerator('uuid'),
      new MockCurrentUser('op-1')
    );

    const result = await useCase.execute({
      productId: 'prod-1',
      sourceLocationId: 'loc-source',
      destinationLocationId: 'loc-dest',
      quantity: 20,
    });

    expect(result.isSuccess()).toBe(true);
    expect(sourceStock.getQuantity()).toBe(30);
    expect(destStock.getQuantity()).toBe(30);
    expect(txManager.executed).toBe(true);
    expect(eventPublisher.publishedEvents).toHaveLength(1);
    expect(eventPublisher.publishedEvents[0].eventName).toBe('InventoryRelocated');
  });

  it('should rollback transaction and return validation failure on capacity violation', async () => {
    const product = Product.create({
      id: 'prod-1',
      categoryId: 'cat-1',
      sku: SKU.from('PROD-MILK'),
      name: 'Milk',
      uom: 'EACH',
      unitVolume: 50.0, // large — will exceed destination capacity
      unitWeight: 1.0,
    });

    const sourceLoc = Location.create({
      id: 'loc-source',
      zoneId: 'zone-1',
      code: 'A01-R01-S01-B01',
      maxVolume: 100,
      maxWeight: 1000,
    });
    const destLoc = Location.create({
      id: 'loc-dest',
      zoneId: 'zone-2',
      code: 'A01-R01-S01-B02',
      maxVolume: 10,
      maxWeight: 1000,
    });
    const sourceStock = StockItem.create({
      id: 'stock-src',
      locationId: 'loc-source',
      productId: 'prod-1',
      quantity: 50,
    });

    const mockInventoryRepo = makeInventoryRepoMock({
      findByProductAndLocationWithLock: vi.fn().mockImplementation(async (_prodId, locId) => {
        if (locId === 'loc-source') return sourceStock;
        return null;
      }),
    });

    const mockWarehouseRepo = makeWarehouseRepoMock({
      findLocationById: vi.fn().mockImplementation(async (id) => {
        if (id === 'loc-source') return sourceLoc;
        if (id === 'loc-dest') return destLoc;
        return null;
      }),
    });

    const mockProductRepo = makeProductRepoMock({ findById: vi.fn().mockResolvedValue(product) });
    const txManager = new MockTransactionManager();

    const useCase = new TransferInventoryUseCase(
      mockInventoryRepo,
      mockWarehouseRepo,
      mockProductRepo,
      new StockMovementDomainService(),
      txManager,
      new MockEventPublisher(),
      new MockUUIDGenerator(),
      new MockCurrentUser()
    );

    const result = await useCase.execute({
      productId: 'prod-1',
      sourceLocationId: 'loc-source',
      destinationLocationId: 'loc-dest',
      quantity: 2,
    });

    expect(result.isFailure()).toBe(true);
    expect(result.getType()).toBe('VALIDATION');
    expect(txManager.rolledBack).toBe(true);
  });

  it('should return NOT_FOUND when product does not exist', async () => {
    const mockInventoryRepo = makeInventoryRepoMock();
    const mockWarehouseRepo = makeWarehouseRepoMock();
    const mockProductRepo = makeProductRepoMock({ findById: vi.fn().mockResolvedValue(null) });
    const txManager = new MockTransactionManager();

    const useCase = new TransferInventoryUseCase(
      mockInventoryRepo,
      mockWarehouseRepo,
      mockProductRepo,
      new StockMovementDomainService(),
      txManager,
      new MockEventPublisher(),
      new MockUUIDGenerator(),
      new MockCurrentUser()
    );

    const result = await useCase.execute({
      productId: 'nonexistent-product-id',
      sourceLocationId: 'loc-source',
      destinationLocationId: 'loc-dest',
      quantity: 5,
    });

    expect(result.isFailure()).toBe(true);
    expect(result.getType()).toBe('NOT_FOUND');
  });
});
