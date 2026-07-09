import { describe, it, expect } from 'vitest';
import { Customer } from './entities/customer.entity.js';
import { SalesOrder } from './entities/sales-order.entity.js';
import { SalesOrderLine } from './entities/sales-order-line.entity.js';
import { Payment } from './value-objects/pricing.vo.js';

describe('Sales Domain Aggregates and Invariants', () => {
  describe('Customer Entity', () => {
    it('should validate credit limit and details update', () => {
      const customer = Customer.create({
        id: 'cust-1',
        customerCode: 'CUST-001',
        legalName: 'Acme Corp',
        displayName: 'Acme',
        email: 'acme@corp.com',
        billingAddress: {},
        shippingAddresses: [],
        creditLimit: 5000,
        status: 'ACTIVE',
        contacts: [],
      });

      expect(customer.getCreditLimit()).toBe(5000);
      expect(customer.getStatus()).toBe('ACTIVE');

      customer.deactivate();
      expect(customer.getStatus()).toBe('INACTIVE');
    });
  });

  describe('SalesOrder and SalesOrderLine', () => {
    it('should recalculate totals and enforce legal state transitions', () => {
      const line = SalesOrderLine.create({
        productId: 'prod-1',
        orderedQuantity: 10,
        allocatedQuantity: 0,
        pickedQuantity: 0,
        packedQuantity: 0,
        shippedQuantity: 0,
        returnedQuantity: 0,
        unitPrice: 100,
        discount: 0.1, // 10%
        tax: 0.05, // 5%
      });

      // discounted price: 90. taxed price: 94.5. total for 10 units: 945
      expect(line.calculateSubtotal()).toBe(945);

      const payment = new Payment('UNPAID', 'Credit Card', 'USD', 0, 945);

      const order = SalesOrder.create({
        id: 'order-1',
        orderNumber: 'SO-001',
        customerId: 'cust-1',
        priority: 'MEDIUM',
        orderSource: 'MANUAL',
        payment,
        totalAmount: 945,
        status: 'DRAFT',
        lines: [line],
      });

      expect(order.getTotalAmount()).toBe(945);

      // Confirm
      order.confirm();
      expect(order.getStatus()).toBe('CONFIRMED');

      // Allocation
      line.allocate(10);
      order.allocate();
      expect(order.getStatus()).toBe('ALLOCATED');

      // Picking
      order.startPicking();
      expect(order.getStatus()).toBe('PICKING');
      line.recordPick(10);
      order.completePicking();
      expect(order.getStatus()).toBe('PICKED');

      // Packing
      order.pack('shipment-1');
      expect(order.getStatus()).toBe('PACKED');
      expect(order.getShipmentId()).toBe('shipment-1');

      // Ship
      order.ship();
      expect(order.getStatus()).toBe('SHIPPED');

      // Cancel should fail now
      expect(() => order.cancel()).toThrow();
    });
  });
});
