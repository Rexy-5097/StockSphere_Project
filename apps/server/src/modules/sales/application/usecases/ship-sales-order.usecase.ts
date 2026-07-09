import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { DispatchShipmentUseCase } from '../../../fulfillment/application/usecases/dispatch-shipment.usecase.js';

export interface ShipSalesOrderInputDTO {
  salesOrderId: string;
  carrier: string;
  trackingNumber: string;
  vehicleNumber?: string;
  driverName?: string;
  dispatchGate?: string;
}

export class ShipSalesOrderUseCase {
  constructor(
    private readonly repo: ISalesRepository,
    private readonly dispatchShipmentUC: DispatchShipmentUseCase,
    private readonly txManager: ITransactionManager,
    private readonly eventPublisher: IEventPublisher,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(input: ShipSalesOrderInputDTO): Promise<Result<void>> {
    try {
      return await this.txManager.execute(async () => {
        // 1. Lock SalesOrder row
        const order = await this.repo.findOrderByIdWithLock(input.salesOrderId);
        if (!order) {
          return Result.notFound(
            new Error(`Sales order with ID: ${input.salesOrderId} not found.`)
          );
        }

        const shipmentId = order.getShipmentId();
        if (!shipmentId) {
          return Result.validation(new Error('No shipment associated with this packed order.'));
        }

        // 2. Invoke WES Dispatch
        const dispatchRes = await this.dispatchShipmentUC.execute({
          shipmentId,
          carrier: input.carrier,
          trackingNumber: input.trackingNumber,
          vehicleNumber: input.vehicleNumber,
          driverName: input.driverName,
          dispatchGate: input.dispatchGate,
        });

        if (!dispatchRes.isSuccess()) {
          throw new Error(`WES shipment dispatch failed: ${dispatchRes.getError().message}`);
        }

        // 3. Record shipped quantities
        for (const line of order.getLines()) {
          line.recordShip(line.getPackedQuantity() - line.getShippedQuantity());
        }

        // 4. Update order status
        order.ship();
        await this.repo.saveOrder(order);

        // Save history and emit event
        await this.repo.saveHistory(
          order.getId(),
          'SHIPPED',
          this.currentUser.getId(),
          `Order shipment dispatched: ${shipmentId}`
        );

        await this.eventPublisher.publish({
          eventName: 'ShipmentDispatched',
          occurredAt: new Date(),
          payload: {
            salesOrderId: order.getId(),
            shipmentId,
            carrier: input.carrier,
            trackingNumber: input.trackingNumber,
          },
        });

        return Result.ok<void>(undefined);
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
