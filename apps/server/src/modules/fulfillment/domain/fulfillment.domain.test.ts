import { describe, it, expect } from 'vitest';
import { FIFOStrategy } from './strategies/fifo.strategy.js';
import { FEFOStrategy } from './strategies/fefo.strategy.js';
import { HighestQuantityStrategy } from './strategies/highest-quantity.strategy.js';
import { ShortestPathStrategy } from './strategies/shortest-path.strategy.js';
import { StockItemWithLocation } from './strategies/pick.strategy.js';
import { StockReservation } from './entities/stock-reservation.entity.js';

describe('WES Domain Entities and Strategies', () => {
  const availableStock: StockItemWithLocation[] = [
    {
      id: 'item-1',
      productId: 'p-1',
      locationId: 'loc-1',
      quantity: 50,
      lotNumber: 'LOT-A',
      receivedDate: new Date('2026-01-01T00:00:00Z'),
      expiryDate: new Date('2026-12-31T00:00:00Z'),
      x: 1,
      y: 1,
      z: 0,
    },
    {
      id: 'item-2',
      productId: 'p-1',
      locationId: 'loc-2',
      quantity: 100,
      lotNumber: 'LOT-B',
      receivedDate: new Date('2026-01-10T00:00:00Z'),
      expiryDate: new Date('2026-06-30T00:00:00Z'), // Expires first
      x: 5,
      y: 5,
      z: 0,
    },
  ];

  describe('FIFOStrategy', () => {
    it('should allocate from oldest received stock item first', async () => {
      const strategy = new FIFOStrategy();
      const allocations = await strategy.selectBins({
        productId: 'p-1',
        quantity: 60,
        availableStock,
      });

      expect(allocations).toHaveLength(2);
      expect(allocations[0].stockItemId).toBe('item-1'); // Oldest
      expect(allocations[0].quantityToAllocate).toBe(50);
      expect(allocations[1].stockItemId).toBe('item-2');
      expect(allocations[1].quantityToAllocate).toBe(10);
    });
  });

  describe('FEFOStrategy', () => {
    it('should allocate from nearest expiring stock item first', async () => {
      const strategy = new FEFOStrategy();
      const allocations = await strategy.selectBins({
        productId: 'p-1',
        quantity: 60,
        availableStock,
      });

      expect(allocations).toHaveLength(1);
      expect(allocations[0].stockItemId).toBe('item-2'); // Expires first
      expect(allocations[0].quantityToAllocate).toBe(60);
    });
  });

  describe('HighestQuantityStrategy', () => {
    it('should allocate from largest bin first', async () => {
      const strategy = new HighestQuantityStrategy();
      const allocations = await strategy.selectBins({
        productId: 'p-1',
        quantity: 60,
        availableStock,
      });

      expect(allocations).toHaveLength(1);
      expect(allocations[0].stockItemId).toBe('item-2'); // 100 qty
      expect(allocations[0].quantityToAllocate).toBe(60);
    });
  });

  describe('ShortestPathStrategy', () => {
    it('should allocate from closest bin by Manhattan distance coordinates', async () => {
      const strategy = new ShortestPathStrategy();
      const allocations = await strategy.selectBins({
        productId: 'p-1',
        quantity: 60,
        availableStock,
        currentCoordinates: { x: 0, y: 0, z: 0 },
      });

      expect(allocations).toHaveLength(2);
      expect(allocations[0].stockItemId).toBe('item-1'); // Distance (1+1+0) = 2 vs (5+5+0) = 10
      expect(allocations[0].quantityToAllocate).toBe(50);
      expect(allocations[1].stockItemId).toBe('item-2');
      expect(allocations[1].quantityToAllocate).toBe(10);
    });
  });

  describe('StockReservation Entity', () => {
    it('should validate reservation expiry and picking progression', () => {
      const res = StockReservation.create({
        id: 'res-1',
        stockItemId: 'item-1',
        productId: 'p-1',
        locationId: 'loc-1',
        reservedQuantity: 10,
        pickedQuantity: 0,
        remainingQuantity: 10,
        reservedAt: new Date('2026-07-06T00:00:00Z'),
        expiresAt: new Date('2026-07-06T02:00:00Z'),
        status: 'RESERVED',
      });

      expect(res.isExpired(new Date('2026-07-06T03:00:00Z'))).toBe(true);

      res.recordPick(6);
      expect(res.getPickedQuantity()).toBe(6);
      expect(res.getRemainingQuantity()).toBe(4);
      expect(res.getStatus()).toBe('RESERVED');

      res.recordPick(4);
      expect(res.getStatus()).toBe('PICKED');
    });
  });
});
