import { Result } from '../../../../core/application/result.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { SalesOrder } from '../../domain/entities/sales-order.entity.js';
import { SalesOrderLine } from '../../domain/entities/sales-order-line.entity.js';
import { Payment } from '../../domain/value-objects/pricing.vo.js';
import { CreateSalesOrderInputDTO, SalesOrderResponseDTO } from '../dtos/sales-order.dto.js';

export class CreateSalesOrderUseCase {
  constructor(
    private readonly repo: ISalesRepository,
    private readonly uuidGenerator: IUUIDGenerator,
    private readonly eventPublisher: IEventPublisher,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(input: CreateSalesOrderInputDTO): Promise<Result<SalesOrderResponseDTO>> {
    try {
      const orderId = this.uuidGenerator.generate();
      const orderNumber = `SO-${Math.floor(100000 + Math.random() * 900000)}`;

      const lines = input.lines.map((l) =>
        SalesOrderLine.create({
          id: this.uuidGenerator.generate(),
          productId: l.productId,
          orderedQuantity: l.orderedQuantity,
          allocatedQuantity: 0,
          pickedQuantity: 0,
          packedQuantity: 0,
          shippedQuantity: 0,
          returnedQuantity: 0,
          unitPrice: l.unitPrice,
          discount: l.discount || 0,
          tax: l.tax || 0,
        })
      );

      // Value objects instantiation
      let totalAmount = 0;
      for (const line of lines) {
        totalAmount += line.calculateSubtotal();
      }

      const payment = new Payment('UNPAID', input.paymentMethod, 'USD', 0, totalAmount);

      const order = SalesOrder.create({
        id: orderId,
        orderNumber,
        customerId: input.customerId,
        priority: input.priority || 'MEDIUM',
        orderSource: 'MANUAL',
        requestedShipDate: input.requestedShipDate ? new Date(input.requestedShipDate) : undefined,
        promisedShipDate: input.promisedShipDate ? new Date(input.promisedShipDate) : undefined,
        shippingMethod: input.shippingMethod,
        payment,
        totalAmount,
        notes: input.notes,
        status: 'DRAFT',
        lines,
      });

      await this.repo.saveOrder(order);

      // Save Audit History
      await this.repo.saveHistory(
        orderId,
        'DRAFT',
        this.currentUser.getId(),
        'Sales order draft created.'
      );

      // Emit event
      await this.eventPublisher.publish({
        eventName: 'SalesOrderCreated',
        occurredAt: order.getCreatedAt(),
        payload: {
          salesOrderId: order.getId(),
          orderNumber: order.getOrderNumber(),
          customerId: order.getCustomerId(),
        },
      });

      const responseLines = order.getLines().map((l) => ({
        productId: l.getProductId(),
        orderedQuantity: l.getOrderedQuantity(),
        allocatedQuantity: l.getAllocatedQuantity(),
        pickedQuantity: l.getPickedQuantity(),
        packedQuantity: l.getPackedQuantity(),
        shippedQuantity: l.getShippedQuantity(),
        returnedQuantity: l.getReturnedQuantity(),
        unitPrice: l.getUnitPrice(),
        discount: l.getDiscount(),
        tax: l.getTax(),
      }));

      return Result.ok<SalesOrderResponseDTO>({
        id: order.getId(),
        orderNumber: order.getOrderNumber(),
        customerId: order.getCustomerId(),
        priority: order.getPriority(),
        orderSource: order.getOrderSource(),
        requestedShipDate: order.getRequestedShipDate()?.toISOString(),
        promisedShipDate: order.getPromisedShipDate()?.toISOString(),
        shippingMethod: order.getShippingMethod(),
        paymentStatus: order.getPayment().status,
        totalAmount: order.getTotalAmount(),
        notes: order.getNotes(),
        status: order.getStatus(),
        shipmentId: order.getShipmentId(),
        lines: responseLines,
        createdAt: order.getCreatedAt().toISOString(),
        updatedAt: order.getUpdatedAt().toISOString(),
      });
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
