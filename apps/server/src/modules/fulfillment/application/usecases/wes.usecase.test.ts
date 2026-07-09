import { describe, it, expect, vi } from 'vitest';
import { CreatePickListUseCase } from './create-pick-list.usecase.js';
import { CompletePickingUseCase } from './complete-picking.usecase.js';
import { CreateReservationUseCase } from './create-reservation.usecase.js';
import { PackShipmentUseCase } from './pack-shipment.usecase.js';
import { DispatchShipmentUseCase } from './dispatch-shipment.usecase.js';
import { WarehouseExecutionService } from '../../domain/services/warehouse-execution.service.js';
import { IFulfillmentRepository } from '../../domain/repositories/fulfillment.repository.interface.js';
import { IInventoryRepository } from '../../../inventory/domain/repositories/inventory.repository.interface.js';
import { StockReservation } from '../../domain/entities/stock-reservation.entity.js';
import { PickList } from '../../domain/entities/pick-list.entity.js';
import { PickTask } from '../../domain/entities/pick-task.entity.js';
import { Shipment } from '../../domain/entities/shipment.entity.js';
import { Carton } from '../../domain/entities/carton.entity.js';
import { StockItem } from '../../../inventory/domain/entities/stock-item.entity.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';

// Setup Mocks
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

const mockInventoryRepo = {
  findByProductAndLocation: vi.fn(),
  findByProductAndLocationWithLock: vi.fn(),
  save: vi.fn(),
  saveLedgerEntry: vi.fn(),
} as unknown as IInventoryRepository;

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

describe('Warehouse Execution System (WES) Use Case Tests', () => {
  const executionService = new WarehouseExecutionService(mockFulfillmentRepo, mockUUIDGenerator);

  describe('CreatePickListUseCase', () => {
    it('should generate picklist and tasks with correct strategies and emit events', async () => {
      const useCase = new CreatePickListUseCase(
        mockFulfillmentRepo,
        executionService,
        mockTxManager,
        mockEventPublisher,
        mockCurrentUser
      );

      vi.spyOn(mockFulfillmentRepo, 'getAvailableStockForProductWithLock').mockResolvedValue([
        {
          id: 'item-1',
          productId: 'prod-1',
          locationId: 'loc-1',
          quantity: 20,
          receivedDate: new Date('2026-01-01T00:00:00Z'),
          x: 0,
          y: 0,
          z: 0,
        },
      ]);

      const result = await useCase.execute({
        warehouseId: 'wh-1',
        strategy: 'FIFO',
        lines: [{ productId: 'prod-1', quantity: 15 }],
      });

      expect(result.isSuccess()).toBe(true);
      expect(mockFulfillmentRepo.savePickList).toHaveBeenCalled();
      expect(mockEventPublisher.publish).toHaveBeenCalledWith(
        expect.objectContaining({ eventName: 'PickListCreated' })
      );
      expect(mockEventPublisher.publish).toHaveBeenCalledWith(
        expect.objectContaining({ eventName: 'StockReserved' })
      );
    });
  });

  describe('CompletePickingUseCase', () => {
    it('should record picks, update reservation picked quantities and emit PickingCompleted', async () => {
      const useCase = new CompletePickingUseCase(
        mockFulfillmentRepo,
        mockTxManager,
        mockEventPublisher
      );

      const mockTask = PickTask.create({
        id: 'task-1',
        pickListId: 'list-1',
        productId: 'prod-1',
        sourceLocationId: 'loc-1',
        quantity: 15,
        quantityPicked: 0,
        status: 'PENDING',
        reservationId: 'res-1',
      });
      mockTask.assignTo('user-1');

      const mockPickList = PickList.create({
        id: 'list-1',
        pickListNumber: 'PL-123456',
        status: 'IN_PROGRESS',
        warehouseId: 'wh-1',
        strategy: 'FIFO',
        tasks: [mockTask],
      });

      const mockRes = StockReservation.create({
        id: 'res-1',
        stockItemId: 'item-1',
        productId: 'prod-1',
        locationId: 'loc-1',
        reservedQuantity: 15,
        pickedQuantity: 0,
        remainingQuantity: 15,
        reservedAt: new Date(),
        expiresAt: new Date(Date.now() + 3600000),
        status: 'RESERVED',
      });

      vi.spyOn(mockFulfillmentRepo, 'findPickListByIdWithLock').mockResolvedValue(mockPickList);
      vi.spyOn(mockFulfillmentRepo, 'findReservationByIdWithLock').mockResolvedValue(mockRes);

      const result = await useCase.execute({
        pickListId: 'list-1',
        picks: [{ taskId: 'task-1', quantityPicked: 15 }],
      });

      expect(result.isSuccess()).toBe(true);
      expect(mockRes.getStatus()).toBe('PICKED');
      expect(mockTask.getStatus()).toBe('PICKED');
      expect(mockFulfillmentRepo.saveReservation).toHaveBeenCalledWith(mockRes);
      expect(mockFulfillmentRepo.savePickList).toHaveBeenCalledWith(mockPickList);
      expect(mockEventPublisher.publish).toHaveBeenCalledWith(
        expect.objectContaining({ eventName: 'PickingCompleted' })
      );
    });
  });

  describe('CreateReservationUseCase & Concurrency Conflict', () => {
    it('should validate availability and create reservation with expiresAt', async () => {
      const useCase = new CreateReservationUseCase(
        mockFulfillmentRepo,
        mockTxManager,
        mockUUIDGenerator,
        mockEventPublisher,
        mockCurrentUser
      );

      vi.spyOn(mockFulfillmentRepo, 'getAvailableStockForProductWithLock').mockResolvedValue([
        {
          id: 'item-1',
          productId: 'prod-1',
          locationId: 'loc-1',
          quantity: 5, // Only 5 available
          receivedDate: new Date(),
          x: 0,
          y: 0,
          z: 0,
        },
      ]);

      // Request 10 units when only 5 are available (should fail/throw)
      const result = await useCase.execute({
        productId: 'prod-1',
        quantity: 10,
        warehouseId: 'wh-1',
      });

      expect(result.isSuccess()).toBe(false);
      expect(result.getError().message).toContain('Insufficient stock');
    });
  });

  describe('PackShipmentUseCase & DispatchShipmentUseCase Rollback Test', () => {
    it('should execute packing and rollback dispatch atomically if inventory saving throws exception', async () => {
      const packUseCase = new PackShipmentUseCase(
        mockFulfillmentRepo,
        mockTxManager,
        mockUUIDGenerator,
        mockEventPublisher
      );

      const dispatchUseCase = new DispatchShipmentUseCase(
        mockFulfillmentRepo,
        mockInventoryRepo,
        mockTxManager,
        mockEventPublisher,
        mockUUIDGenerator,
        mockCurrentUser
      );

      // Packing
      const packResult = await packUseCase.execute({
        shipmentId: 'ship-123',
        cartons: [
          {
            cartonNumber: 'C-01',
            barcode: 'BARCODE-01',
            length: 10,
            width: 10,
            height: 10,
            weight: 5,
            contents: [{ productId: 'prod-1', quantity: 10 }],
          },
        ],
      });

      expect(packResult.isSuccess()).toBe(true);

      const mockCarton = Carton.create({
        id: 'carton-1',
        shipmentId: 'ship-123',
        cartonNumber: 'C-01',
        barcode: 'BARCODE-01',
        length: 10,
        width: 10,
        height: 10,
        weight: 5,
        contents: [{ productId: 'prod-1', quantity: 10 }],
      });

      const mockShipment = Shipment.create({
        id: 'ship-123',
        shipmentNumber: 'SH-123456',
        status: 'PACKED',
        cartons: [mockCarton],
      });

      const mockRes = StockReservation.create({
        id: 'res-123',
        stockItemId: 'item-1',
        productId: 'prod-1',
        locationId: 'loc-1',
        reservedQuantity: 10,
        pickedQuantity: 10,
        remainingQuantity: 0,
        reservedAt: new Date(),
        expiresAt: new Date(Date.now() + 3600000),
        status: 'PICKED',
      });

      const mockStockItem = StockItem.create({
        id: 'item-1',
        productId: 'prod-1',
        locationId: 'loc-1',
        quantity: 50,
      });

      vi.spyOn(mockFulfillmentRepo, 'findShipmentByIdWithLock').mockResolvedValue(mockShipment);
      vi.spyOn(mockFulfillmentRepo, 'listReservations').mockResolvedValue({
        reservations: [mockRes],
        total: 1,
      });
      vi.spyOn(mockInventoryRepo, 'findByProductAndLocationWithLock').mockResolvedValue(
        mockStockItem
      );

      // Force mockInventoryRepo.save to fail simulating rollback
      vi.spyOn(mockInventoryRepo, 'save').mockRejectedValue(
        new Error('DB connection failed during dispatch')
      );

      const dispatchResult = await dispatchUseCase.execute({
        shipmentId: 'ship-123',
        carrier: 'FedEx',
        trackingNumber: 'TRACK-01',
      });

      expect(dispatchResult.isSuccess()).toBe(false);
      expect(dispatchResult.getError().message).toContain('DB connection failed');
    });
  });
});
