import { describe, it, expect, vi } from 'vitest';
import { CreateSupplierUseCase } from './create-supplier.usecase.js';
import { CreatePurchaseOrderUseCase } from './create-purchase-order.usecase.js';
import { SubmitPurchaseOrderUseCase } from './submit-purchase-order.usecase.js';
import { ApprovePurchaseOrderUseCase } from './approve-purchase-order.usecase.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';
import { IProductRepository } from '../../../product/domain/repositories/product.repository.interface.js';
import { Supplier } from '../../domain/entities/supplier.entity.js';
import { PurchaseOrder } from '../../domain/entities/purchase-order.entity.js';
import { Product } from '../../../product/domain/entities/product.entity.js';
import { SKU } from '../../../product/domain/value-objects/sku.js';

class MockUUIDGenerator {
  public generate(): string {
    return 'new-uuid-123';
  }
}

describe('Purchase Order & Supplier CRUD UseCases', () => {
  describe('CreateSupplierUseCase', () => {
    it('should successfully save a valid supplier', async () => {
      const mockPurchaseRepo: IPurchaseRepository = {
        findById: vi.fn(),
        findByIdWithLock: vi.fn(),
        findByPoNumber: vi.fn(),
        save: vi.fn(),
        delete: vi.fn(),
        list: vi.fn(),
        findSupplierById: vi.fn(),
        findBySupplierCode: vi.fn().mockResolvedValue(null), // Unique
        saveSupplier: vi.fn().mockResolvedValue(undefined),
        deleteSupplier: vi.fn(),
        listSuppliers: vi.fn(),
        saveReceipt: vi.fn(),
        findReceiptById: vi.fn(),
        findByReceiptNumber: vi.fn(),
        saveHistoryEntry: vi.fn(),
        getHistory: vi.fn(),
      };

      const useCase = new CreateSupplierUseCase(mockPurchaseRepo, new MockUUIDGenerator());
      const result = await useCase.execute({
        supplierCode: 'SUP-11111',
        legalName: 'First Test Vendor LLC',
        status: 'ACTIVE',
      });

      expect(result.isSuccess()).toBe(true);
      expect(result.getValue().id).toBe('new-uuid-123');
      expect(mockPurchaseRepo.saveSupplier).toHaveBeenCalled();
    });

    it('should fail with conflict when code already exists', async () => {
      const existing = Supplier.create({
        id: 'existing-id',
        supplierCode: 'SUP-11111',
        legalName: 'Existing Supplier',
        status: 'ACTIVE',
      });

      const mockPurchaseRepo: IPurchaseRepository = {
        findById: vi.fn(),
        findByIdWithLock: vi.fn(),
        findByPoNumber: vi.fn(),
        save: vi.fn(),
        delete: vi.fn(),
        list: vi.fn(),
        findSupplierById: vi.fn(),
        findBySupplierCode: vi.fn().mockResolvedValue(existing),
        saveSupplier: vi.fn(),
        deleteSupplier: vi.fn(),
        listSuppliers: vi.fn(),
        saveReceipt: vi.fn(),
        findReceiptById: vi.fn(),
        findByReceiptNumber: vi.fn(),
        saveHistoryEntry: vi.fn(),
        getHistory: vi.fn(),
      };

      const useCase = new CreateSupplierUseCase(mockPurchaseRepo, new MockUUIDGenerator());
      const result = await useCase.execute({
        supplierCode: 'SUP-11111',
        legalName: 'First Test Vendor LLC',
        status: 'ACTIVE',
      });

      expect(result.isFailure()).toBe(true);
      expect(result.getType()).toBe('CONFLICT');
    });
  });

  describe('CreatePurchaseOrderUseCase', () => {
    it('should fail when supplier is inactive', async () => {
      const supplier = Supplier.create({
        id: 'sup-inactive',
        supplierCode: 'SUP-99999',
        legalName: 'Inactive Vendor',
        status: 'INACTIVE', // Inactive supplier
      });

      const mockPurchaseRepo: IPurchaseRepository = {
        findById: vi.fn(),
        findByIdWithLock: vi.fn(),
        findByPoNumber: vi.fn(),
        save: vi.fn(),
        delete: vi.fn(),
        list: vi.fn(),
        findSupplierById: vi.fn().mockResolvedValue(supplier),
        findBySupplierCode: vi.fn(),
        saveSupplier: vi.fn(),
        deleteSupplier: vi.fn(),
        listSuppliers: vi.fn(),
        saveReceipt: vi.fn(),
        findReceiptById: vi.fn(),
        findByReceiptNumber: vi.fn(),
        saveHistoryEntry: vi.fn(),
        getHistory: vi.fn(),
      };

      const useCase = new CreatePurchaseOrderUseCase(
        mockPurchaseRepo,
        {} as unknown as IProductRepository,
        new MockUUIDGenerator()
      );
      const result = await useCase.execute({
        supplierId: 'sup-inactive',
        poNumber: 'PO-2026-0002',
        lines: [
          {
            productId: 'prod-1',
            quantityOrdered: 5,
            unitCost: 20,
            uom: 'PCS',
          },
        ],
      });

      expect(result.isFailure()).toBe(true);
      expect(result.getType()).toBe('VALIDATION');
      expect(result.getError()?.message).toContain('inactive supplier');
    });

    it('should successfully build PO, aggregate correct totals, and save', async () => {
      const supplier = Supplier.create({
        id: 'sup-active',
        supplierCode: 'SUP-88888',
        legalName: 'Active Vendor',
        status: 'ACTIVE',
      });

      const product = Product.create({
        id: 'prod-1',
        categoryId: 'cat-1',
        sku: SKU.from('PROD-SKU-001'),
        name: 'Cool Product',
        uom: 'PCS',
        unitVolume: 0.1,
        unitWeight: 0.5,
      });

      const mockPurchaseRepo: IPurchaseRepository = {
        findById: vi.fn(),
        findByIdWithLock: vi.fn(),
        findByPoNumber: vi.fn().mockResolvedValue(null),
        save: vi.fn().mockResolvedValue(undefined),
        delete: vi.fn(),
        list: vi.fn(),
        findSupplierById: vi.fn().mockResolvedValue(supplier),
        findBySupplierCode: vi.fn(),
        saveSupplier: vi.fn(),
        deleteSupplier: vi.fn(),
        listSuppliers: vi.fn(),
        saveReceipt: vi.fn(),
        findReceiptById: vi.fn(),
        findByReceiptNumber: vi.fn(),
        saveHistoryEntry: vi.fn(),
        getHistory: vi.fn(),
      };

      const mockProductRepo: IProductRepository = {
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

      const useCase = new CreatePurchaseOrderUseCase(
        mockPurchaseRepo,
        mockProductRepo,
        new MockUUIDGenerator()
      );

      const result = await useCase.execute({
        supplierId: 'sup-active',
        poNumber: 'PO-2026-0002',
        lines: [
          {
            productId: 'prod-1',
            quantityOrdered: 10,
            unitCost: 100.0,
            taxRate: 0.1,
            discount: 50.0,
            uom: 'PCS',
          },
        ],
      });

      expect(result.isSuccess()).toBe(true);
      const val = result.getValue();
      expect(val.grandTotal).toBe(1045.0); // ((10 * 100) - 50) * 1.1 = 1045
      expect(val.status).toBe('DRAFT');
    });
  });

  describe('Submit, Approve and Reopen PurchaseOrders', () => {
    it('should enforce state machine transitions correctly through use cases', async () => {
      const po = PurchaseOrder.create({
        id: 'po-1',
        supplierId: 'sup-1',
        poNumber: 'PO-001',
        status: 'DRAFT',
        lines: [],
      });

      const mockPurchaseRepo: IPurchaseRepository = {
        findById: vi.fn().mockResolvedValue(po),
        findByIdWithLock: vi.fn(),
        findByPoNumber: vi.fn(),
        save: vi.fn().mockResolvedValue(undefined),
        delete: vi.fn(),
        list: vi.fn(),
        findSupplierById: vi.fn(),
        findBySupplierCode: vi.fn(),
        saveSupplier: vi.fn(),
        deleteSupplier: vi.fn(),
        listSuppliers: vi.fn(),
        saveReceipt: vi.fn(),
        findReceiptById: vi.fn(),
        findByReceiptNumber: vi.fn(),
        saveHistoryEntry: vi.fn(),
        getHistory: vi.fn(),
      };

      const submitUseCase = new SubmitPurchaseOrderUseCase(mockPurchaseRepo);
      const approveUseCase = new ApprovePurchaseOrderUseCase(mockPurchaseRepo);

      // Submit
      let res = await submitUseCase.execute('po-1');
      expect(res.isSuccess()).toBe(true);
      expect(po.getStatus()).toBe('SUBMITTED');

      // Approve
      res = await approveUseCase.execute('po-1');
      expect(res.isSuccess()).toBe(true);
      expect(po.getStatus()).toBe('APPROVED');
    });
  });
});
