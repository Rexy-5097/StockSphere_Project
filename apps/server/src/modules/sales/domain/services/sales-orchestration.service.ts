import { ISalesRepository } from '../repositories/sales.repository.interface.js';
import { WarehouseExecutionService } from '../../../fulfillment/domain/services/warehouse-execution.service.js';
import { IFulfillmentRepository } from '../../../fulfillment/domain/repositories/fulfillment.repository.interface.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { OrderAllocation } from '../entities/order-allocation.entity.js';

export class SalesOrchestrationService {
  constructor(
    private readonly repo: ISalesRepository,
    private readonly fulfillmentRepo: IFulfillmentRepository,
    private readonly wesService: WarehouseExecutionService,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator,
    private readonly eventPublisher: IEventPublisher
  ) {}

  public async confirmOrder(salesOrderId: string, changedBy: string): Promise<void> {
    await this.txManager.execute(async () => {
      // 1. Lock SalesOrder row
      const order = await this.repo.findOrderByIdWithLock(salesOrderId);
      if (!order) {
        throw new Error(`Sales order with ID: ${salesOrderId} not found.`);
      }

      // 2. Lock Customer row
      const customer = await this.repo.findCustomerByIdWithLock(order.getCustomerId());
      if (!customer) {
        throw new Error(`Customer with ID: ${order.getCustomerId()} not found.`);
      }

      // 3. Verify Credit Limit
      const outstanding = await this.repo.getOutstandingBalanceForCustomer(customer.getId());
      const currentTotal = order.getTotalAmount();

      if (outstanding + currentTotal > customer.getCreditLimit()) {
        throw new Error(
          `Order confirmation failed: Customer credit limit exceeded. Limit: ${customer.getCreditLimit()}, Outstanding + Order Total: ${outstanding + currentTotal}`
        );
      }

      // 4. Confirm order
      order.confirm();
      await this.repo.saveOrder(order);

      // 5. Save History & Emit Event
      await this.repo.saveHistory(
        salesOrderId,
        'CONFIRMED',
        changedBy,
        'Sales order confirmed and credit limit checked.'
      );

      await this.eventPublisher.publish({
        eventName: 'SalesOrderConfirmed',
        occurredAt: new Date(),
        payload: {
          salesOrderId: order.getId(),
          orderNumber: order.getOrderNumber(),
          customerId: order.getCustomerId(),
          totalAmount: order.getTotalAmount(),
        },
      });
    });
  }

  public async allocateInventory(
    salesOrderId: string,
    warehouseId: string,
    changedBy: string
  ): Promise<void> {
    await this.txManager.execute(async () => {
      // 1. Lock SalesOrder row
      const order = await this.repo.findOrderByIdWithLock(salesOrderId);
      if (!order) {
        throw new Error(`Sales order with ID: ${salesOrderId} not found.`);
      }

      // Map lines for picking orchestration
      const pickingLines = order.getLines().map((line) => ({
        productId: line.getProductId(),
        quantity: line.getOrderedQuantity(),
      }));

      try {
        // 2. Delegate to WES for pessimistic reservations & tasks creation
        const pickList = await this.wesService.executePickingOrchestration({
          warehouseId,
          strategy: 'FIFO', // Default strategy
          lines: pickingLines,
          reservedBy: changedBy,
        });

        // Save picklist and tasks inside WES
        await this.fulfillmentRepo.savePickList(pickList);

        // 3. Map order allocations
        for (const task of pickList.getTasks()) {
          const line = order.getLine(task.getProductId());
          if (line) {
            line.allocate(task.getQuantity());

            const alloc = OrderAllocation.create({
              id: this.uuidGenerator.generate(),
              salesOrderId: order.getId(),
              salesOrderLineId: line.getId() || this.uuidGenerator.generate(),
              warehouseId,
              reservationId: task.getReservationId(),
              pickListId: pickList.getId(),
              allocatedQuantity: task.getQuantity(),
            });

            await this.repo.saveAllocation(alloc);
          }
        }

        // 4. Transition order status
        order.allocate();
        await this.repo.saveOrder(order);

        // Save History
        await this.repo.saveHistory(
          salesOrderId,
          order.getStatus(),
          changedBy,
          `Inventory allocated via WES picklist: ${pickList.getPickListNumber()}`
        );

        // Emit Events
        await this.eventPublisher.publish({
          eventName: 'InventoryAllocated',
          occurredAt: new Date(),
          payload: {
            salesOrderId: order.getId(),
            pickListId: pickList.getId(),
          },
        });

        await this.eventPublisher.publish({
          eventName: 'PickingStarted',
          occurredAt: new Date(),
          payload: {
            salesOrderId: order.getId(),
            pickListId: pickList.getId(),
          },
        });
      } catch (error) {
        // If allocation failed due to insufficient stock, transition order to BACKORDERED
        order.allocate(); // sets status to BACKORDERED since allocatedQuantity is 0
        await this.repo.saveOrder(order);
        await this.repo.saveHistory(
          salesOrderId,
          'BACKORDERED',
          changedBy,
          `Inventory allocation failed: ${(error as Error).message}`
        );

        await this.eventPublisher.publish({
          eventName: 'BackorderCreated',
          occurredAt: new Date(),
          payload: {
            salesOrderId: order.getId(),
            reason: (error as Error).message,
          },
        });

        throw error;
      }
    });
  }
}
