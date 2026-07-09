import { describe, it, expect } from 'vitest';
import { Supplier } from './entities/supplier.entity.js';
import { PurchaseOrder } from './entities/purchase-order.entity.js';
import { PurchaseOrderLine } from './entities/purchase-order-line.entity.js';
import { GoodsReceipt } from './entities/goods-receipt.entity.js';
import { GoodsReceiptLine } from './entities/goods-receipt-line.entity.js';
import { GoodsReceiptMatchingDomainService } from './services/goods-receipt-matching.domain-service.js';
import {
  InvalidPurchaseOrderStatusTransitionException,
  SupplierCodeInvalidException,
  OverReceivingException,
  InvalidPurchaseOrderStateException,
} from './exceptions/purchase-domain.exception.js';

describe('Procurement Domain Entity & Lifecycle Tests', () => {
  describe('Supplier Aggregate', () => {
    it('should successfully instantiate a valid supplier with active status', () => {
      const supplier = Supplier.create({
        id: 'sup-1',
        supplierCode: 'SUP-12345',
        legalName: 'Global Logistics Corp',
        status: 'ACTIVE',
        email: 'info@globallogistics.com',
        rating: 4.8,
      });

      expect(supplier.getId()).toBe('sup-1');
      expect(supplier.getSupplierCode()).toBe('SUP-12345');
      expect(supplier.isActive()).toBe(true);
    });

    it('should throw an error for invalid supplier codes', () => {
      expect(() =>
        Supplier.create({
          id: 'sup-2',
          supplierCode: 'INVALID-CODE',
          legalName: 'Fail Supplier',
          status: 'ACTIVE',
        })
      ).toThrow(SupplierCodeInvalidException);
    });

    it('should handle activation and deactivation transitions', () => {
      const supplier = Supplier.create({
        id: 'sup-1',
        supplierCode: 'SUP-12345',
        legalName: 'Global Logistics Corp',
        status: 'ACTIVE',
      });

      supplier.deactivate();
      expect(supplier.isActive()).toBe(false);
      expect(supplier.getStatus()).toBe('INACTIVE');

      supplier.activate();
      expect(supplier.isActive()).toBe(true);
    });
  });

  describe('PurchaseOrderLine Entities', () => {
    it('should correctly calculate line subtotals, tax amounts, and totals with discounts', () => {
      const line = PurchaseOrderLine.create({
        id: 'pol-1',
        purchaseOrderId: 'po-1',
        productId: 'prod-1',
        quantityOrdered: 10,
        quantityReceived: 0,
        unitCost: 100.0,
        taxRate: 0.1, // 10% tax
        discount: 50.0, // 50.0 flat discount
        uom: 'PCS',
      });

      // Subtotal = (100 * 10) - 50 = 950
      expect(line.getSubtotal()).toBe(950.0);
      // Tax Amount = 950 * 0.1 = 95
      expect(line.getTaxAmount()).toBe(95.0);
      // Total = 950 + 95 = 1045
      expect(line.getTotal()).toBe(1045.0);
    });
  });

  describe('PurchaseOrder Aggregate State Transitions', () => {
    const makeDraftPo = () =>
      PurchaseOrder.create({
        id: 'po-1',
        supplierId: 'sup-1',
        poNumber: 'PO-2026-0001',
        status: 'DRAFT',
        lines: [],
      });

    it('should allow valid lifecycle state transitions', () => {
      const po = makeDraftPo();
      expect(po.getStatus()).toBe('DRAFT');

      po.transitionTo('SUBMITTED');
      expect(po.getStatus()).toBe('SUBMITTED');

      po.transitionTo('APPROVED');
      expect(po.getStatus()).toBe('APPROVED');

      po.transitionTo('PARTIALLY_RECEIVED');
      expect(po.getStatus()).toBe('PARTIALLY_RECEIVED');

      po.transitionTo('COMPLETED');
      expect(po.getStatus()).toBe('COMPLETED');

      po.transitionTo('CLOSED');
      expect(po.getStatus()).toBe('CLOSED');
    });

    it('should allow reopening a CLOSED purchase order', () => {
      const po = makeDraftPo();
      po.transitionTo('SUBMITTED');
      po.transitionTo('APPROVED');
      po.transitionTo('COMPLETED');
      po.transitionTo('CLOSED');

      po.transitionTo('APPROVED', 'Reopening for adjustments');
      expect(po.getStatus()).toBe('APPROVED');
      expect(po.getStatusHistory()).toHaveLength(5);
    });

    it('should block invalid status transitions', () => {
      const po = makeDraftPo();
      expect(() => po.transitionTo('APPROVED')).toThrow(
        InvalidPurchaseOrderStatusTransitionException
      );
    });
  });

  describe('GoodsReceiptMatchingDomainService', () => {
    it('should prevent goods receipt on draft or submitted PO status', () => {
      const po = PurchaseOrder.create({
        id: 'po-1',
        supplierId: 'sup-1',
        poNumber: 'PO-2026-0001',
        status: 'SUBMITTED',
        lines: [
          PurchaseOrderLine.create({
            id: 'pol-1',
            purchaseOrderId: 'po-1',
            productId: 'prod-1',
            quantityOrdered: 10,
            quantityReceived: 0,
            unitCost: 50.0,
            uom: 'PCS',
          }),
        ],
      });

      const receipt = GoodsReceipt.create({
        id: 'gr-1',
        purchaseOrderId: 'po-1',
        warehouseId: 'wh-1',
        userId: 'user-1',
        receiptNumber: 'GR-12345',
        lines: [
          GoodsReceiptLine.create({
            id: 'grl-1',
            goodsReceiptId: 'gr-1',
            purchaseOrderLineId: 'pol-1',
            quantityReceived: 5,
            locationId: 'loc-1',
            receivedCondition: 'GOOD',
          }),
        ],
      });

      const matchingService = new GoodsReceiptMatchingDomainService();
      expect(() => matchingService.processReceipt(po, receipt)).toThrow(
        InvalidPurchaseOrderStateException
      );
    });

    it('should prevent over-receiving PO lines', () => {
      const po = PurchaseOrder.create({
        id: 'po-1',
        supplierId: 'sup-1',
        poNumber: 'PO-2026-0001',
        status: 'APPROVED',
        lines: [
          PurchaseOrderLine.create({
            id: 'pol-1',
            purchaseOrderId: 'po-1',
            productId: 'prod-1',
            quantityOrdered: 10,
            quantityReceived: 0,
            unitCost: 50.0,
            uom: 'PCS',
          }),
        ],
      });

      const receipt = GoodsReceipt.create({
        id: 'gr-1',
        purchaseOrderId: 'po-1',
        warehouseId: 'wh-1',
        userId: 'user-1',
        receiptNumber: 'GR-12345',
        lines: [
          GoodsReceiptLine.create({
            id: 'grl-1',
            goodsReceiptId: 'gr-1',
            purchaseOrderLineId: 'pol-1',
            quantityReceived: 12, // Over ordered limit of 10
            locationId: 'loc-1',
            receivedCondition: 'GOOD',
          }),
        ],
      });

      const matchingService = new GoodsReceiptMatchingDomainService();
      expect(() => matchingService.processReceipt(po, receipt)).toThrow(OverReceivingException);
    });
  });
});
