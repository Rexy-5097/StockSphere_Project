import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { IFulfillmentRepository } from '../../../fulfillment/domain/repositories/fulfillment.repository.interface.js';

export interface DeliverSalesOrderInputDTO {
  salesOrderId: string;
  receiverName: string;
  receiverSignature: string;
  proofOfDelivery?: string;
}

export class DeliverSalesOrderUseCase {
  constructor(
    private readonly repo: ISalesRepository,
    private readonly fulfillmentRepo: IFulfillmentRepository,
    private readonly txManager: ITransactionManager,
    private readonly eventPublisher: IEventPublisher,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(input: DeliverSalesOrderInputDTO): Promise<Result<void>> {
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
          return Result.validation(new Error('No shipment associated with this shipped order.'));
        }

        // 2. Load WES shipment row and update delivery details
        const shipment = await this.fulfillmentRepo.findShipmentByIdWithLock(shipmentId);
        if (shipment) {
          shipment.deliver({
            receiverName: input.receiverName,
            receiverSignature: input.receiverSignature,
            proofOfDelivery: input.proofOfDelivery,
          });
          await this.fulfillmentRepo.saveShipment(shipment);
        }

        // 3. Update order status
        order.deliver();
        await this.repo.saveOrder(order);

        // Save history and emit event
        await this.repo.saveHistory(
          order.getId(),
          'DELIVERED',
          this.currentUser.getId(),
          `Order shipment delivered: ${shipmentId}`
        );

        await this.eventPublisher.publish({
          eventName: 'ShipmentDelivered',
          occurredAt: new Date(),
          payload: {
            salesOrderId: order.getId(),
            shipmentId,
            receiverName: input.receiverName,
          },
        });

        await this.eventPublisher.publish({
          eventName: 'SalesOrderCompleted',
          occurredAt: new Date(),
          payload: {
            salesOrderId: order.getId(),
            orderNumber: order.getOrderNumber(),
          },
        });

        return Result.ok<void>(undefined);
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
