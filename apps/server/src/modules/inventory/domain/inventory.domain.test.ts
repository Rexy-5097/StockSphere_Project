import { describe, it, expect } from 'vitest';
import { StockItem } from './entities/stock-item.entity.js';
import { StockMovementDomainService } from './services/stock-movement.domain-service.js';
import { Location } from '../../warehouse/domain/entities/location.entity.js';
import { Product } from '../../product/domain/entities/product.entity.js';
import { SKU } from '../../product/domain/value-objects/sku.js';
import { NegativeStockException } from './exceptions/inventory-domain.exception.js';
import { LocationCapacityExceededException } from '../../warehouse/domain/exceptions/warehouse-domain.exception.js';

describe('Inventory Context Domain Invariants', () => {
  describe('StockItem Entity', () => {
    it('should initialize successfully and enable increments and decrements', () => {
      const stock = StockItem.create({
        id: 'stock-001',
        locationId: 'loc-001',
        productId: 'prod-001',
        quantity: 100,
      });

      stock.add(50);
      expect(stock.getQuantity()).toBe(150);

      stock.deduct(30);
      expect(stock.getQuantity()).toBe(120);
    });

    it('should throw an exception if decrement drops quantity below zero', () => {
      const stock = StockItem.create({
        id: 'stock-002',
        locationId: 'loc-001',
        productId: 'prod-001',
        quantity: 10,
      });

      expect(() => stock.deduct(11)).toThrow(NegativeStockException);
    });
  });

  describe('StockMovementDomainService', () => {
    it('should relocation quantities atomically and return ledger entry log', () => {
      const product = Product.create({
        id: 'prod-001',
        categoryId: 'cat-001',
        sku: SKU.from('PROD-OAT-MILK-1L'),
        name: 'Oat Milk 1L',
        uom: 'EACH',
        unitVolume: 0.01,
        unitWeight: 1.0,
      });

      const locSource = Location.create({
        id: 'loc-source-001',
        zoneId: 'zone-001',
        code: 'A01-R01-S01-B01',
        maxVolume: 100,
        maxWeight: 1000,
      });

      const locDest = Location.create({
        id: 'loc-dest-002',
        zoneId: 'zone-002',
        code: 'A01-R01-S01-B02',
        maxVolume: 10, // Small volume capacity limit
        maxWeight: 200,
      });

      const sourceStock = StockItem.create({
        id: 'stock-source-001',
        locationId: locSource.getId(),
        productId: product.getId(),
        quantity: 100,
      });

      const destStock = StockItem.create({
        id: 'stock-dest-002',
        locationId: locDest.getId(),
        productId: product.getId(),
        quantity: 0,
      });

      const service = new StockMovementDomainService();
      const ledgerEntry = service.relocate(
        'ledger-001',
        product,
        locSource,
        locDest,
        sourceStock,
        destStock,
        50,
        'user-admin'
      );

      expect(sourceStock.getQuantity()).toBe(50);
      expect(destStock.getQuantity()).toBe(50);
      expect(ledgerEntry.getProductId()).toBe(product.getId());
      expect(ledgerEntry.getQuantity()).toBe(50);
      expect(ledgerEntry.getAdjustmentReason()).toBe('RELOCATION');
    });

    it('should abort relocation and assert exception if destination capacity limits are crossed', () => {
      const product = Product.create({
        id: 'prod-001',
        categoryId: 'cat-001',
        sku: SKU.from('PROD-OAT-MILK-1L'),
        name: 'Oat Milk 1L',
        uom: 'EACH',
        unitVolume: 1.0, // Very bulky
        unitWeight: 10.0,
      });

      const locSource = Location.create({
        id: 'loc-source-001',
        zoneId: 'zone-001',
        code: 'A01-R01-S01-B01',
        maxVolume: 100,
        maxWeight: 1000,
      });

      const locDest = Location.create({
        id: 'loc-dest-002',
        zoneId: 'zone-002',
        code: 'A01-R01-S01-B02',
        maxVolume: 5, // Volume limit is 5 cubic meters
        maxWeight: 200,
      });

      const sourceStock = StockItem.create({
        id: 'stock-source-001',
        locationId: locSource.getId(),
        productId: product.getId(),
        quantity: 10,
      });

      const destStock = StockItem.create({
        id: 'stock-dest-002',
        locationId: locDest.getId(),
        productId: product.getId(),
        quantity: 0,
      });

      const service = new StockMovementDomainService();

      // Relocating 6 items requires 6.0 cubic meters which exceeds location limit (5)
      expect(() => {
        service.relocate(
          'ledger-002',
          product,
          locSource,
          locDest,
          sourceStock,
          destStock,
          6,
          'user-admin'
        );
      }).toThrow(LocationCapacityExceededException);
    });
  });
});
