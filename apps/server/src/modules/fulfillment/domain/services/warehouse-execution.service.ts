import { IFulfillmentRepository } from '../repositories/fulfillment.repository.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { PickStrategyFactory } from '../strategies/pick-strategy.factory.js';
import { StockReservation } from '../entities/stock-reservation.entity.js';
import { PickTask } from '../entities/pick-task.entity.js';
import { PickList } from '../entities/pick-list.entity.js';

export class WarehouseExecutionService {
  constructor(
    private readonly repo: IFulfillmentRepository,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async executePickingOrchestration(params: {
    warehouseId: string;
    strategy: 'FIFO' | 'FEFO' | 'QTY_HIGH' | 'DIST_LOW';
    lines: { productId: string; quantity: number }[];
    currentCoordinates?: { x: number; y: number; z: number };
    reservedBy: string;
    expiresInMinutes?: number;
  }): Promise<PickList> {
    const pickListId = this.uuidGenerator.generate();
    const pickListNumber = `PL-${Math.floor(100000 + Math.random() * 900000)}`;
    const expiresMinutes = params.expiresInMinutes || 120; // Default to 2 hours reservation
    const expiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000);

    const tasks: PickTask[] = [];

    for (const line of params.lines) {
      // 1. Lock and retrieve available stock for this product
      const availableStock = await this.repo.getAvailableStockForProductWithLock(line.productId);

      // 2. Select picking strategy
      const pickStrategy = PickStrategyFactory.getStrategy(params.strategy);

      // 3. Allocate bins
      const allocations = await pickStrategy.selectBins({
        productId: line.productId,
        quantity: line.quantity,
        availableStock,
        currentCoordinates: params.currentCoordinates,
      });

      // 4. Create reservations and tasks
      for (const alloc of allocations) {
        const reservationId = this.uuidGenerator.generate();
        const reservation = StockReservation.create({
          id: reservationId,
          stockItemId: alloc.stockItemId,
          productId: line.productId,
          locationId: alloc.locationId,
          reservedQuantity: alloc.quantityToAllocate,
          pickedQuantity: 0,
          remainingQuantity: alloc.quantityToAllocate,
          pickListId,
          reservedBy: params.reservedBy,
          reservedAt: new Date(),
          expiresAt,
          status: 'RESERVED',
        });

        // Save reservation
        await this.repo.saveReservation(reservation);

        const taskId = this.uuidGenerator.generate();
        tasks.push(
          PickTask.create({
            id: taskId,
            pickListId,
            productId: line.productId,
            sourceLocationId: alloc.locationId,
            quantity: alloc.quantityToAllocate,
            quantityPicked: 0,
            status: 'PENDING',
            lotNumber: alloc.lotNumber,
            reservationId,
          })
        );
      }
    }

    const pickList = PickList.create({
      id: pickListId,
      pickListNumber,
      status: 'CREATED',
      warehouseId: params.warehouseId,
      strategy: params.strategy,
      tasks,
    });

    return pickList;
  }
}
