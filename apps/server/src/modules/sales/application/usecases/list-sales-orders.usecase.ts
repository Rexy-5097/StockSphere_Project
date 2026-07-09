import { Result } from '../../../../core/application/result.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { SalesOrderResponseDTO } from '../dtos/sales-order.dto.js';

export class ListSalesOrdersUseCase {
  constructor(private readonly repo: ISalesRepository) {}

  public async execute(params: {
    limit: number;
    offset: number;
  }): Promise<Result<{ orders: SalesOrderResponseDTO[]; total: number }>> {
    const result = await this.repo.listOrders(params);
    const mapped = result.orders.map((order) => {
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

      return {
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
      };
    });

    return Result.ok({
      orders: mapped,
      total: result.total,
    });
  }
}
