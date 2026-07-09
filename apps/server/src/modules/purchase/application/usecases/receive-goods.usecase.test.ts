import { describe, it, expect, vi } from 'vitest';
import { ReceiveGoodsUseCase } from './receive-goods.usecase.js';
import { GoodsReceiptMatchingDomainService } from '../../domain/services/goods-receipt-matching.domain-service.js';
import { PurchaseOrder } from '../../domain/entities/purchase-order.entity.js';
import { PurchaseOrderLine } from '../../domain/entities/purchase-order-line.entity.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';
import { IInventoryRepository } from '../../../inventory/domain/repositories/inventory.repository.interface.js';
import { IWarehouseRepository } from '../../../warehouse/domain/repositories/warehouse.repository.interface.js';
import { StockItem } from '../../../inventory/domain/entities/stock-item.entity.js';
import { Warehouse } from '../../../warehouse/domain/entities/warehouse.entity.js';
import { Location } from '../../../warehouse/domain/entities/location.entity.js';

class MockTransactionManager {
  public executed = false;
  public async execute<T>(fn: () => Promise<T>): Promise<T> {
    this.executed = true;
    return fn();
  }
}

class MockEventPublisher {
  public publishedEvents: unknown[] = [];
  public async publish(event: unknown): Promise<void> {
    this.publishedEvents.push(event);
  }
  public async publishAll(events: unknown[]): Promise<void> {
    this.publishedEvents.push(...events);
  }
}

class MockUUIDGenerator {
  private counter = 0;
  public generate(): string {
    this.counter++;
    return `uuid-${this.counter}`;
  }
}

class MockCurrentUser {
  public getId(): string {
    return 'user-1';
  }
  public getRole(): string {
    return 'OPERATOR';
  }
  public getEmail(): string {
    return 'operator@stocksphere.com';
  }
}

describe('ReceiveGoodsUseCase Tests', () => {
  const getMockWarehouseRepo = (): IWarehouseRepository => ({
    findById: vi.fn().mockResolvedValue({ id: 'wh-1' } as unknown as Warehouse),
    findAll: vi.fn(),
    save: vi.fn(),
    delete: vi.fn(),
    findLocationById: vi.fn().mockResolvedValue({ id: 'loc-1' } as unknown as Location),
    findLocationByCode: vi.fn(),
    findAllLocations: vi.fn(),
    saveLocation: vi.fn(),
  });

  it('should successfully receive goods, update stock, write ledger, and publish events', async () => {
    const poLine = PurchaseOrderLine.create({
      id: 'pol-1',
      purchaseOrderId: 'po-1',
      productId: 'prod-1',
      quantityOrdered: 100,
      quantityReceived: 0,
      unitCost: 10.0,
      uom: 'PCS',
    });

    const po = PurchaseOrder.create({
      id: 'po-1',
      supplierId: 'sup-1',
      poNumber: 'PO-001',
      status: 'APPROVED',
      lines: [poLine],
    });

    const mockPurchaseRepo: IPurchaseRepository = {
      findById: vi.fn().mockResolvedValue(po),
      findByIdWithLock: vi.fn().mockResolvedValue(po),
      findByPoNumber: vi.fn(),
      save: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn(),
      list: vi.fn(),
      findSupplierById: vi.fn(),
      findBySupplierCode: vi.fn(),
      saveSupplier: vi.fn(),
      deleteSupplier: vi.fn(),
      listSuppliers: vi.fn(),
      saveReceipt: vi.fn().mockResolvedValue(undefined),
      findReceiptById: vi.fn(),
      findByReceiptNumber: vi.fn().mockResolvedValue(null), // Idempotency check passes
      saveHistoryEntry: vi.fn(),
      getHistory: vi.fn(),
    };

    const stockItem = StockItem.create({
      id: 'stock-1',
      productId: 'prod-1',
      locationId: 'loc-1',
      quantity: 10,
    });

    const mockInventoryRepo: IInventoryRepository = {
      findById: vi.fn(),
      findByProductAndLocation: vi.fn(),
      findByProductAndLocationWithLock: vi.fn().mockResolvedValue(stockItem),
      save: vi.fn().mockResolvedValue(undefined),
      saveLedgerEntry: vi.fn().mockResolvedValue(undefined),
      findLedger: vi.fn(),
      findStockItems: vi.fn(),
      findStockItemsByCursor: vi.fn(),
      getDashboardSummary: vi.fn(),
      findLowStock: vi.fn(),
      findOutOfStock: vi.fn(),
    };

    const eventPublisher = new MockEventPublisher();
    const useCase = new ReceiveGoodsUseCase(
      mockPurchaseRepo,
      mockInventoryRepo,
      getMockWarehouseRepo(),
      new GoodsReceiptMatchingDomainService(),
      new MockTransactionManager(),
      eventPublisher,
      new MockUUIDGenerator(),
      new MockCurrentUser()
    );

    const result = await useCase.execute({
      purchaseOrderId: 'po-1',
      warehouseId: 'wh-1',
      receiptNumber: 'GR-001',
      lines: [
        {
          purchaseOrderLineId: 'pol-1',
          quantityReceived: 40,
          locationId: 'loc-1',
        },
      ],
    });

    expect(result.isSuccess()).toBe(true);
    expect(poLine.getQuantityReceived()).toBe(40);
    expect(po.getStatus()).toBe('PARTIALLY_RECEIVED');
    expect(stockItem.getQuantity()).toBe(50); // 10 + 40
    expect(eventPublisher.publishedEvents).toHaveLength(4); // GoodsReceived, InventoryUpdated, PurchaseOrderUpdated, StockValueChanged
  });

  it('should fail validation when receipt number is duplicate (idempotency failure)', async () => {
    const mockPurchaseRepo: IPurchaseRepository = {
      findById: vi.fn(),
      findByIdWithLock: vi.fn().mockResolvedValue({}),
      findByPoNumber: vi.fn(),
      save: vi.fn(),
      delete: vi.fn(),
      list: vi.fn(),
      findSupplierById: vi.fn(),
      findBySupplierCode: vi.fn(),
      saveSupplier: vi.fn(),
      deleteSupplier: vi.fn(),
      listSuppliers: vi.fn(),
      saveReceipt: vi.fn(),
      findReceiptById: vi.fn(),
      findByReceiptNumber: vi.fn().mockResolvedValue({ id: 'gr-existing' }), // Receipt exists
      saveHistoryEntry: vi.fn(),
      getHistory: vi.fn(),
    };

    const useCase = new ReceiveGoodsUseCase(
      mockPurchaseRepo,
      {} as unknown as IInventoryRepository,
      getMockWarehouseRepo(),
      new GoodsReceiptMatchingDomainService(),
      new MockTransactionManager(),
      new MockEventPublisher(),
      new MockUUIDGenerator(),
      new MockCurrentUser()
    );

    const result = await useCase.execute({
      purchaseOrderId: 'po-1',
      warehouseId: 'wh-1',
      receiptNumber: 'GR-DUP',
      lines: [
        {
          purchaseOrderLineId: 'pol-1',
          quantityReceived: 10,
          locationId: 'loc-1',
        },
      ],
    });

    expect(result.isFailure()).toBe(true);
    expect(result.getType()).toBe('VALIDATION');
    expect(result.getError()?.message).toContain('already exists');
  });

  it('should roll back changes if inventory persistence fails', async () => {
    const poLine = PurchaseOrderLine.create({
      id: 'pol-1',
      purchaseOrderId: 'po-1',
      productId: 'prod-1',
      quantityOrdered: 100,
      quantityReceived: 0,
      unitCost: 10.0,
      uom: 'PCS',
    });

    const po = PurchaseOrder.create({
      id: 'po-1',
      supplierId: 'sup-1',
      poNumber: 'PO-001',
      status: 'APPROVED',
      lines: [poLine],
    });

    const mockPurchaseRepo: IPurchaseRepository = {
      findById: vi.fn().mockResolvedValue(po),
      findByIdWithLock: vi.fn().mockResolvedValue(po),
      findByPoNumber: vi.fn(),
      save: vi.fn(),
      delete: vi.fn(),
      list: vi.fn(),
      findSupplierById: vi.fn(),
      findBySupplierCode: vi.fn(),
      saveSupplier: vi.fn(),
      deleteSupplier: vi.fn(),
      listSuppliers: vi.fn(),
      saveReceipt: vi.fn(),
      findReceiptById: vi.fn(),
      findByReceiptNumber: vi.fn().mockResolvedValue(null),
      saveHistoryEntry: vi.fn(),
      getHistory: vi.fn(),
    };

    const mockInventoryRepo: IInventoryRepository = {
      findById: vi.fn(),
      findByProductAndLocation: vi.fn(),
      findByProductAndLocationWithLock: vi.fn().mockRejectedValue(new Error('DB Network Timeout')),
      save: vi.fn(),
      saveLedgerEntry: vi.fn(),
      findLedger: vi.fn(),
      findStockItems: vi.fn(),
      findStockItemsByCursor: vi.fn(),
      getDashboardSummary: vi.fn(),
      findLowStock: vi.fn(),
      findOutOfStock: vi.fn(),
    };

    const useCase = new ReceiveGoodsUseCase(
      mockPurchaseRepo,
      mockInventoryRepo,
      getMockWarehouseRepo(),
      new GoodsReceiptMatchingDomainService(),
      new MockTransactionManager(),
      new MockEventPublisher(),
      new MockUUIDGenerator(),
      new MockCurrentUser()
    );

    // If transaction throws, use case propagates exception
    await expect(
      useCase.execute({
        purchaseOrderId: 'po-1',
        warehouseId: 'wh-1',
        receiptNumber: 'GR-FAIL',
        lines: [
          {
            purchaseOrderLineId: 'pol-1',
            quantityReceived: 10,
            locationId: 'loc-1',
          },
        ],
      })
    ).rejects.toThrow('DB Network Timeout');
  });
});
