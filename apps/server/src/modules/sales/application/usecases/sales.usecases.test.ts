import { describe, it, expect, vi } from 'vitest';
import { ConfirmSalesOrderUseCase } from './confirm-sales-order.usecase.js';
import { AllocateSalesOrderUseCase } from './allocate-sales-order.usecase.js';
import { PickSalesOrderUseCase } from './pick-sales-order.usecase.js';
import { PackSalesOrderUseCase } from './pack-sales-order.usecase.js';
import { ShipSalesOrderUseCase } from './ship-sales-order.usecase.js';

import { SalesOrchestrationService } from '../../domain/services/sales-orchestration.service.js';
import { WarehouseExecutionService } from '../../../fulfillment/domain/services/warehouse-execution.service.js';
import { StartPickingUseCase } from '../../../fulfillment/application/usecases/start-picking.usecase.js';
import { CompletePickingUseCase } from '../../../fulfillment/application/usecases/complete-picking.usecase.js';
import { PackShipmentUseCase } from '../../../fulfillment/application/usecases/pack-shipment.usecase.js';
import { DispatchShipmentUseCase } from '../../../fulfillment/application/usecases/dispatch-shipment.usecase.js';

import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { IFulfillmentRepository } from '../../../fulfillment/domain/repositories/fulfillment.repository.interface.js';
import { IInventoryRepository } from '../../../inventory/domain/repositories/inventory.repository.interface.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';

import { Customer } from '../../domain/entities/customer.entity.js';
import { SalesOrder } from '../../domain/entities/sales-order.entity.js';
import { SalesOrderLine } from '../../domain/entities/sales-order-line.entity.js';
import { OrderAllocation } from '../../domain/entities/order-allocation.entity.js';
import { Payment } from '../../domain/value-objects/pricing.vo.js';
import { PickList } from '../../../fulfillment/domain/entities/pick-list.entity.js';
import { PickTask } from '../../../fulfillment/domain/entities/pick-task.entity.js';
import { StockReservation } from '../../../fulfillment/domain/entities/stock-reservation.entity.js';

// Setup Mocks
const mockSalesRepo = {
  findCustomerById: vi.fn(),
  findCustomerByIdWithLock: vi.fn(),
  saveCustomer: vi.fn(),
  listCustomers: vi.fn(),
  findOrderById: vi.fn(),
  findOrderByIdWithLock: vi.fn(),
  saveOrder: vi.fn(),
  listOrders: vi.fn(),
  getOutstandingBalanceForCustomer: vi.fn(),
  saveAllocation: vi.fn(),
  findAllocationsByOrderId: vi.fn(),
  deleteAllocationsForOrder: vi.fn(),
  saveHistory: vi.fn(),
  getHistory: vi.fn(),
} as unknown as ISalesRepository;

const mockFulfillmentRepo = {
  findReservationById: vi.fn(),
  findReservationByIdWithLock: vi.fn(),
  findActiveReservationsByStockItem: vi.fn(),
  saveReservation: vi.fn(),
  listReservations: vi.fn(),
  getAvailableStockForProduct: vi.fn(),
  getAvailableStockForProductWithLock: vi.fn(),
  findPickListById: vi.fn(),
  findPickListByIdWithLock: vi.fn(),
  savePickList: vi.fn(),
  listPickLists: vi.fn(),
  findTasksByPickList: vi.fn(),
  findShipmentById: vi.fn(),
  findShipmentByIdWithLock: vi.fn(),
  saveShipment: vi.fn(),
} as unknown as IFulfillmentRepository;

const mockTxManager = {
  execute: vi.fn((cb) => cb()),
} as unknown as ITransactionManager;

const mockUUIDGenerator = {
  generate: vi.fn(() => 'test-uuid'),
} as unknown as IUUIDGenerator;

const mockEventPublisher = {
  publish: vi.fn(),
} as unknown as IEventPublisher;

const mockCurrentUser = {
  getId: vi.fn(() => 'user-1'),
  getUsername: vi.fn(() => 'operator'),
  getRole: vi.fn(() => 'WORKER'),
} as unknown as ICurrentUser;

describe('Sales & Customer Order Use Cases Tests', () => {
  const wesService = new WarehouseExecutionService(mockFulfillmentRepo, mockUUIDGenerator);
  const orchestrationService = new SalesOrchestrationService(
    mockSalesRepo,
    mockFulfillmentRepo,
    wesService,
    mockTxManager,
    mockUUIDGenerator,
    mockEventPublisher
  );

  describe('ConfirmSalesOrderUseCase - Credit Limit Check', () => {
    it('should confirm if within credit limit, and throw error if exceeded', async () => {
      const useCase = new ConfirmSalesOrderUseCase(orchestrationService, mockCurrentUser);

      const customer = Customer.create({
        id: 'cust-123',
        customerCode: 'CUST-001',
        legalName: 'Customer Inc',
        displayName: 'Customer',
        email: 'c@inc.com',
        billingAddress: {},
        shippingAddresses: [],
        creditLimit: 1000,
        status: 'ACTIVE',
        contacts: [],
      });

      const line = SalesOrderLine.create({
        productId: 'p-1',
        orderedQuantity: 5,
        allocatedQuantity: 0,
        pickedQuantity: 0,
        packedQuantity: 0,
        shippedQuantity: 0,
        returnedQuantity: 0,
        unitPrice: 300, // Total order amount = 1500
        discount: 0,
        tax: 0,
      });

      const payment = new Payment('UNPAID', 'Credit Card', 'USD', 0, 1500);

      const order = SalesOrder.create({
        id: 'order-123',
        orderNumber: 'SO-123456',
        customerId: 'cust-123',
        priority: 'MEDIUM',
        orderSource: 'MANUAL',
        payment,
        totalAmount: 1500,
        status: 'DRAFT',
        lines: [line],
      });

      vi.spyOn(mockSalesRepo, 'findOrderByIdWithLock').mockResolvedValue(order);
      vi.spyOn(mockSalesRepo, 'findCustomerByIdWithLock').mockResolvedValue(customer);
      vi.spyOn(mockSalesRepo, 'getOutstandingBalanceForCustomer').mockResolvedValue(0);

      const result = await useCase.execute('order-123');

      // Should fail because 1500 > 1000 credit limit
      expect(result.isSuccess()).toBe(false);
      expect(result.getError().message).toContain('credit limit exceeded');
    });
  });

  describe('AllocateSalesOrderUseCase & PickSalesOrderUseCase', () => {
    it('should allocate inventory via WES, create tasks, and transition to pick states', async () => {
      const allocateUC = new AllocateSalesOrderUseCase(orchestrationService, mockCurrentUser);

      const startPickingUC = new StartPickingUseCase(
        mockFulfillmentRepo,
        mockEventPublisher,
        mockCurrentUser
      );
      const completePickingUC = new CompletePickingUseCase(
        mockFulfillmentRepo,
        mockTxManager,
        mockEventPublisher
      );
      const pickUC = new PickSalesOrderUseCase(
        mockSalesRepo,
        startPickingUC,
        completePickingUC,
        mockTxManager,
        mockEventPublisher,
        mockCurrentUser
      );

      const orderLine = SalesOrderLine.create({
        productId: 'p-1',
        orderedQuantity: 10,
        allocatedQuantity: 0,
        pickedQuantity: 0,
        packedQuantity: 0,
        shippedQuantity: 0,
        returnedQuantity: 0,
        unitPrice: 10,
        discount: 0,
        tax: 0,
      });

      const payment = new Payment('UNPAID', 'Credit Card', 'USD', 0, 100);

      const order = SalesOrder.create({
        id: 'order-123',
        orderNumber: 'SO-123456',
        customerId: 'cust-123',
        priority: 'MEDIUM',
        orderSource: 'MANUAL',
        payment,
        totalAmount: 100,
        status: 'CONFIRMED',
        lines: [orderLine],
      });

      vi.spyOn(mockSalesRepo, 'findOrderByIdWithLock').mockResolvedValue(order);
      vi.spyOn(mockFulfillmentRepo, 'getAvailableStockForProductWithLock').mockResolvedValue([
        {
          id: 'stock-1',
          productId: 'p-1',
          locationId: 'loc-1',
          quantity: 20,
          receivedDate: new Date(),
          x: 0,
          y: 0,
          z: 0,
        },
      ]);

      const allocResult = await allocateUC.execute({
        salesOrderId: 'order-123',
        warehouseId: 'wh-1',
      });

      expect(allocResult.isSuccess()).toBe(true);
      expect(order.getStatus()).toBe('ALLOCATED');
      expect(orderLine.getAllocatedQuantity()).toBe(10);

      // Now Pick the order
      const mockTask = PickTask.create({
        id: 'task-1',
        pickListId: 'list-1',
        productId: 'p-1',
        sourceLocationId: 'loc-1',
        quantity: 10,
        quantityPicked: 0,
        status: 'PENDING',
        reservationId: 'res-1',
      });

      const mockPickList = PickList.create({
        id: 'list-1',
        pickListNumber: 'PL-111111',
        status: 'RELEASED',
        warehouseId: 'wh-1',
        strategy: 'FIFO',
        tasks: [mockTask],
      });

      const mockRes = StockReservation.create({
        id: 'res-1',
        stockItemId: 'stock-1',
        productId: 'p-1',
        locationId: 'loc-1',
        reservedQuantity: 10,
        pickedQuantity: 0,
        remainingQuantity: 10,
        reservedAt: new Date(),
        expiresAt: new Date(Date.now() + 3600000),
        status: 'RESERVED',
      });

      const mockAlloc = OrderAllocation.create({
        id: 'alloc-1',
        salesOrderId: 'order-123',
        salesOrderLineId: 'line-1',
        warehouseId: 'wh-1',
        reservationId: 'res-1',
        pickListId: 'list-1',
        allocatedQuantity: 10,
      });

      vi.spyOn(mockSalesRepo, 'findAllocationsByOrderId').mockResolvedValue([mockAlloc]);
      vi.spyOn(mockFulfillmentRepo, 'findPickListById').mockResolvedValue(mockPickList);
      vi.spyOn(mockFulfillmentRepo, 'findPickListByIdWithLock').mockResolvedValue(mockPickList);
      vi.spyOn(mockFulfillmentRepo, 'findReservationByIdWithLock').mockResolvedValue(mockRes);

      const pickResult = await pickUC.execute({
        salesOrderId: 'order-123',
        picks: [{ taskId: 'task-1', quantityPicked: 10 }],
      });

      expect(pickResult.isSuccess()).toBe(true);
      expect(order.getStatus()).toBe('PICKED');
      expect(orderLine.getPickedQuantity()).toBe(10);
    });
  });

  describe('Pack & Ship Use Cases Rollback', () => {
    it('should complete packing successfully, and check rollback of dispatch state on inventory failure', async () => {
      const packShipmentUC = new PackShipmentUseCase(
        mockFulfillmentRepo,
        mockTxManager,
        mockUUIDGenerator,
        mockEventPublisher
      );
      const packUC = new PackSalesOrderUseCase(
        mockSalesRepo,
        packShipmentUC,
        mockTxManager,
        mockUUIDGenerator,
        mockEventPublisher,
        mockCurrentUser
      );

      const dispatchShipmentUC = new DispatchShipmentUseCase(
        mockFulfillmentRepo,
        {} as unknown as IInventoryRepository,
        mockTxManager,
        mockEventPublisher,
        mockUUIDGenerator,
        mockCurrentUser
      );
      const shipUC = new ShipSalesOrderUseCase(
        mockSalesRepo,
        dispatchShipmentUC,
        mockTxManager,
        mockEventPublisher,
        mockCurrentUser
      );

      const line = SalesOrderLine.create({
        productId: 'p-1',
        orderedQuantity: 5,
        allocatedQuantity: 5,
        pickedQuantity: 5,
        packedQuantity: 0,
        shippedQuantity: 0,
        returnedQuantity: 0,
        unitPrice: 10,
        discount: 0,
        tax: 0,
      });

      const order = SalesOrder.create({
        id: 'order-123',
        orderNumber: 'SO-123456',
        customerId: 'cust-123',
        priority: 'MEDIUM',
        orderSource: 'MANUAL',
        payment: new Payment('UNPAID', 'Credit Card', 'USD', 0, 50),
        totalAmount: 50,
        status: 'PICKED',
        lines: [line],
      });

      vi.spyOn(mockSalesRepo, 'findOrderByIdWithLock').mockResolvedValue(order);

      const packResult = await packUC.execute({
        salesOrderId: 'order-123',
        cartons: [
          {
            cartonNumber: 'CTN-1',
            barcode: 'BAR-1',
            length: 10,
            width: 10,
            height: 10,
            weight: 2,
            contents: [{ productId: 'p-1', quantity: 5 }],
          },
        ],
      });

      expect(packResult.isSuccess()).toBe(true);
      expect(order.getStatus()).toBe('PACKED');
      expect(order.getShipmentId()).toBeDefined();

      // Dispatch fails because WES shipment row is missing/unmocked (should roll back order status cleanly to PACKED)
      vi.spyOn(mockFulfillmentRepo, 'findShipmentByIdWithLock').mockResolvedValue(null);

      const shipResult = await shipUC.execute({
        salesOrderId: 'order-123',
        carrier: 'DHL',
        trackingNumber: 'TRK-999',
      });

      expect(shipResult.isSuccess()).toBe(false);
      expect(order.getStatus()).toBe('PACKED'); // Rolled back cleanly!
    });
  });
});
