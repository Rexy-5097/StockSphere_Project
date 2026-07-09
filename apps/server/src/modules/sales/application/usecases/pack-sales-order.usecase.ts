import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { PackShipmentUseCase } from '../../../fulfillment/application/usecases/pack-shipment.usecase.js';
import { CartonInputDTO } from '../../../fulfillment/application/dtos/packing.dto.js';

export interface PackSalesOrderInputDTO {
  salesOrderId: string;
  cartons: CartonInputDTO[];
}

export class PackSalesOrderUseCase {
  constructor(
    private readonly repo: ISalesRepository,
    private readonly packShipmentUC: PackShipmentUseCase,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator,
    private readonly eventPublisher: IEventPublisher,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(input: PackSalesOrderInputDTO): Promise<Result<void>> {
    try {
      return await this.txManager.execute(async () => {
        // 1. Lock SalesOrder row
        const order = await this.repo.findOrderByIdWithLock(input.salesOrderId);
        if (!order) {
          return Result.notFound(
            new Error(`Sales order with ID: ${input.salesOrderId} not found.`)
          );
        }

        const shipmentId = this.uuidGenerator.generate();

        // 2. Invoke WES Pack
        const packRes = await this.packShipmentUC.execute({
          shipmentId,
          cartons: input.cartons,
        });

        if (!packRes.isSuccess()) {
          throw new Error(`WES packing failed: ${packRes.getError().message}`);
        }

        // 3. Update line packed quantities
        for (const carton of input.cartons) {
          for (const content of carton.contents) {
            const line = order.getLine(content.productId);
            if (line) {
              line.recordPack(content.quantity);
            }
          }
        }

        // 4. Update order status
        order.pack(shipmentId);
        await this.repo.saveOrder(order);

        // Save history and emit event
        await this.repo.saveHistory(
          order.getId(),
          'PACKED',
          this.currentUser.getId(),
          `Order packed into WES shipment: ${shipmentId}`
        );

        await this.eventPublisher.publish({
          eventName: 'ShipmentCreated',
          occurredAt: new Date(),
          payload: {
            salesOrderId: order.getId(),
            shipmentId,
          },
        });

        await this.eventPublisher.publish({
          eventName: 'ShipmentPacked',
          occurredAt: new Date(),
          payload: {
            salesOrderId: order.getId(),
            shipmentId,
          },
        });

        return Result.ok<void>(undefined);
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
