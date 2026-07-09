import { Customer } from '../../domain/entities/customer.entity.js';
import { SalesOrder } from '../../domain/entities/sales-order.entity.js';
import { SalesOrderLine } from '../../domain/entities/sales-order-line.entity.js';
import { OrderAllocation } from '../../domain/entities/order-allocation.entity.js';
import { Payment } from '../../domain/value-objects/pricing.vo.js';

interface CustomerRow {
  id: string;
  customerCode: string;
  legalName: string;
  displayName: string;
  email: string;
  phone?: string | null;
  billingAddress: unknown;
  shippingAddresses: unknown;
  taxNumber?: string | null;
  creditLimit: string | number;
  paymentTerms?: string | null;
  status: string;
  contacts: unknown;
  createdAt: string | Date;
  updatedAt: string | Date;
}

interface SalesOrderRow {
  id: string;
  orderNumber: string;
  customerId: string;
  priority: string;
  orderSource: string;
  requestedShipDate?: string | Date | null;
  promisedShipDate?: string | Date | null;
  shippingMethod?: string | null;
  paymentStatus: string;
  paymentMethod?: string | null;
  currency: string;
  paidAmount: string | number;
  remainingAmount: string | number;
  paymentReference?: string | null;
  totalAmount: string | number;
  notes?: string | null;
  status: string;
  shipmentId?: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

interface SalesOrderLineRow {
  id: string;
  productId: string;
  orderedQuantity: string | number;
  allocatedQuantity: string | number;
  pickedQuantity: string | number;
  packedQuantity: string | number;
  shippedQuantity: string | number;
  returnedQuantity: string | number;
  unitPrice: string | number;
  discount: string | number;
  tax: string | number;
}

interface OrderAllocationRow {
  id: string;
  salesOrderId: string;
  salesOrderLineId: string;
  warehouseId: string;
  reservationId: string;
  pickListId?: string | null;
  allocatedQuantity: string | number;
  createdAt: string | Date;
}

export class SalesMapper {
  public static toDomainCustomer(row: CustomerRow): Customer {
    return Customer.create({
      id: row.id,
      customerCode: row.customerCode,
      legalName: row.legalName,
      displayName: row.displayName,
      email: row.email,
      phone: row.phone ?? undefined,
      billingAddress: (row.billingAddress as Record<string, unknown>) || {},
      shippingAddresses: (row.shippingAddresses as Record<string, unknown>[]) || [],
      taxNumber: row.taxNumber ?? undefined,
      creditLimit: Number(row.creditLimit),
      paymentTerms: row.paymentTerms ?? undefined,
      status: row.status as 'ACTIVE' | 'INACTIVE',
      contacts: (row.contacts as Record<string, unknown>[]) || [],
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    });
  }

  public static toDomainSalesOrder(row: SalesOrderRow, lines: SalesOrderLine[] = []): SalesOrder {
    const payment = new Payment(
      row.paymentStatus as 'UNPAID' | 'PARTIALLY_PAID' | 'PAID',
      row.paymentMethod ?? undefined,
      row.currency,
      Number(row.paidAmount),
      Number(row.remainingAmount),
      row.paymentReference ?? undefined
    );

    return SalesOrder.create({
      id: row.id,
      orderNumber: row.orderNumber,
      customerId: row.customerId,
      priority: row.priority as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
      orderSource: row.orderSource,
      requestedShipDate: row.requestedShipDate ? new Date(row.requestedShipDate) : undefined,
      promisedShipDate: row.promisedShipDate ? new Date(row.promisedShipDate) : undefined,
      shippingMethod: row.shippingMethod ?? undefined,
      payment,
      totalAmount: Number(row.totalAmount),
      notes: row.notes ?? undefined,
      status: row.status as
        | 'DRAFT'
        | 'CONFIRMED'
        | 'ALLOCATED'
        | 'BACKORDERED'
        | 'PICKING'
        | 'PICKED'
        | 'PACKED'
        | 'SHIPPED'
        | 'DELIVERED'
        | 'CANCELLED',
      shipmentId: row.shipmentId ?? undefined,
      lines,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    });
  }

  public static toDomainSalesOrderLine(row: SalesOrderLineRow): SalesOrderLine {
    return SalesOrderLine.create({
      id: row.id,
      productId: row.productId,
      orderedQuantity: Number(row.orderedQuantity),
      allocatedQuantity: Number(row.allocatedQuantity),
      pickedQuantity: Number(row.pickedQuantity),
      packedQuantity: Number(row.packedQuantity),
      shippedQuantity: Number(row.shippedQuantity),
      returnedQuantity: Number(row.returnedQuantity),
      unitPrice: Number(row.unitPrice),
      discount: Number(row.discount),
      tax: Number(row.tax),
    });
  }

  public static toDomainAllocation(row: OrderAllocationRow): OrderAllocation {
    return OrderAllocation.create({
      id: row.id,
      salesOrderId: row.salesOrderId,
      salesOrderLineId: row.salesOrderLineId,
      warehouseId: row.warehouseId,
      reservationId: row.reservationId,
      pickListId: row.pickListId ?? undefined,
      allocatedQuantity: Number(row.allocatedQuantity),
      createdAt: new Date(row.createdAt),
    });
  }
}
