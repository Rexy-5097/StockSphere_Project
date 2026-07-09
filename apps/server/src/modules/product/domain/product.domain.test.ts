import { describe, it, expect } from 'vitest';
import { SKU } from './value-objects/sku.js';
import { Product } from './entities/product.entity.js';
import { Category } from './entities/category.entity.js';
import { InvalidSKUException } from './exceptions/product-domain.exception.js';

describe('Product Context Domain Invariants', () => {
  describe('SKU Value Object', () => {
    it('should initialize successfully with valid alphanumeric SKU formatting', () => {
      const sku1 = SKU.from('PROD-OAT-MILK-1L');
      const sku2 = SKU.from('PROD_CHIPOTLE_SAUCE');

      expect(sku1.getValue()).toBe('PROD-OAT-MILK-1L');
      expect(sku2.getValue()).toBe('PROD_CHIPOTLE_SAUCE');
    });

    it('should throw an exception for invalid formatting patterns', () => {
      expect(() => SKU.from('AB')).toThrow(InvalidSKUException); // Too short
      expect(() => SKU.from('PROD@MILK')).toThrow(InvalidSKUException); // Special characters
    });

    it('should correctly assert equivalence regardless of capitalization', () => {
      const sku1 = SKU.from('PROD-OAT-MILK-1L');
      const sku2 = SKU.from('prod-oat-milk-1l');

      expect(sku1.equals(sku2)).toBe(true);
    });
  });

  describe('Product Entity', () => {
    it('should initialize successfully with valid credentials and volumes', () => {
      const product = Product.create({
        id: 'prod-001',
        categoryId: 'cat-001',
        sku: SKU.from('PROD-OAT-MILK-1L'),
        name: 'Oat Milk Barista 1L',
        uom: 'EACH',
        unitVolume: 0.0015,
        unitWeight: 1.05,
      });

      expect(product.getId()).toBe('prod-001');
      expect(product.getUnitVolume()).toBe(0.0015);
      expect(product.getUnitWeight()).toBe(1.05);
    });

    it('should assert error when given non-positive volume or weight metrics', () => {
      expect(() => {
        Product.create({
          id: 'prod-002',
          categoryId: 'cat-001',
          sku: SKU.from('PROD-OAT-MILK-1L'),
          name: 'Invalid Prod',
          uom: 'EACH',
          unitVolume: 0,
          unitWeight: 1.05,
        });
      }).toThrow('Product volume and weight must be greater than zero.');
    });
  });

  describe('Category Entity', () => {
    it('should initialize category hierarchy correctly', () => {
      const parent = Category.create({
        id: 'cat-parent-001',
        name: 'Groceries',
      });

      const child = Category.create({
        id: 'cat-child-002',
        name: 'Chilled Milk',
        parentId: parent.getId(),
      });

      expect(child.getParentId()).toBe(parent.getId());
      expect(child.getName()).toBe('Chilled Milk');
    });
  });
});
