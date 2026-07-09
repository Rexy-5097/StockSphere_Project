import { describe, it, expect } from 'vitest';
import { StockItem } from './stock-item.entity.js';
import { NegativeStockException } from '../exceptions/inventory-domain.exception.js';

describe('StockItem Domain Entity', () => {
  it('should create a StockItem with valid props', () => {
    const item = StockItem.create({
      id: 'item-1',
      locationId: 'loc-1',
      productId: 'prod-1',
      quantity: 100,
    });

    expect(item.getId()).toBe('item-1');
    expect(item.getQuantity()).toBe(100);
    expect(item.getReceivedDate()).toBeInstanceOf(Date);
  });

  it('should throw NegativeStockException when created with negative quantity', () => {
    expect(() =>
      StockItem.create({ id: 'x', locationId: 'l', productId: 'p', quantity: -1 })
    ).toThrow(NegativeStockException);
  });

  it('should add quantity correctly', () => {
    const item = StockItem.create({ id: 'x', locationId: 'l', productId: 'p', quantity: 50 });
    item.add(25);
    expect(item.getQuantity()).toBe(75);
  });

  it('should throw when adding zero or negative quantity', () => {
    const item = StockItem.create({ id: 'x', locationId: 'l', productId: 'p', quantity: 50 });
    expect(() => item.add(0)).toThrow();
    expect(() => item.add(-5)).toThrow();
  });

  it('should deduct quantity correctly', () => {
    const item = StockItem.create({ id: 'x', locationId: 'l', productId: 'p', quantity: 50 });
    item.deduct(20);
    expect(item.getQuantity()).toBe(30);
  });

  it('should throw NegativeStockException when deducting beyond available stock', () => {
    const item = StockItem.create({ id: 'x', locationId: 'l', productId: 'p', quantity: 10 });
    expect(() => item.deduct(11)).toThrow(NegativeStockException);
  });

  it('should allow deducting exact available quantity to zero', () => {
    const item = StockItem.create({ id: 'x', locationId: 'l', productId: 'p', quantity: 10 });
    item.deduct(10);
    expect(item.getQuantity()).toBe(0);
  });

  it('should adjust quantity to a specific value', () => {
    const item = StockItem.create({ id: 'x', locationId: 'l', productId: 'p', quantity: 80 });
    item.adjust(45);
    expect(item.getQuantity()).toBe(45);
  });

  it('should adjust to zero without error (full shrinkage)', () => {
    const item = StockItem.create({ id: 'x', locationId: 'l', productId: 'p', quantity: 80 });
    item.adjust(0);
    expect(item.getQuantity()).toBe(0);
  });

  it('should throw NegativeStockException when adjusting to negative value', () => {
    const item = StockItem.create({ id: 'x', locationId: 'l', productId: 'p', quantity: 80 });
    expect(() => item.adjust(-1)).toThrow(NegativeStockException);
  });

  it('should retain lot and serial numbers', () => {
    const item = StockItem.create({
      id: 'x',
      locationId: 'l',
      productId: 'p',
      quantity: 10,
      lotNumber: 'LOT-2025-A',
      serialNumber: 'SN-0001',
    });
    expect(item.getLotNumber()).toBe('LOT-2025-A');
    expect(item.getSerialNumber()).toBe('SN-0001');
  });
});
