import { eq, and, notInArray, count, sql } from 'drizzle-orm';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { Customer } from '../../domain/entities/customer.entity.js';
import { SalesOrder } from '../../domain/entities/sales-order.entity.js';
import { OrderAllocation } from '../../domain/entities/order-allocation.entity.js';
import { db } from '../../../../core/database/db.js';
import { getClient } from '../../../../core/database/transaction-context.js';
import { MeasurePerformance } from '../../../../core/http/metrics.js';
import { mapDatabaseException } from '../../../../core/database/database-exception.mapper.js';
import {
  customers,
  salesOrders,
  salesOrderLines,
  orderAllocations,
  salesOrderHistory,
} from './sales.schema.js';
import { SalesMapper } from './sales.mapper.js';

export class SalesRepositoryAdapter implements ISalesRepository {
  @MeasurePerformance()
  public async findCustomerById(id: string): Promise<Customer | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(customers)
        .where(and(eq(customers.id, id), sql`${customers.deletedAt} IS NULL`));
      if (!row) return null;
      return SalesMapper.toDomainCustomer(row);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findCustomerByIdWithLock(id: string): Promise<Customer | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(customers)
        .where(and(eq(customers.id, id), sql`${customers.deletedAt} IS NULL`))
        .for('update');
      if (!row) return null;
      return SalesMapper.toDomainCustomer(row);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async saveCustomer(customer: Customer): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(customers)
        .values({
          id: customer.getId(),
          customerCode: customer.getCustomerCode(),
          legalName: customer.getLegalName(),
          displayName: customer.getDisplayName(),
          email: customer.getEmail(),
          phone: customer.getPhone() ?? null,
          billingAddress: customer.getBillingAddress(),
          shippingAddresses: customer.getShippingAddresses(),
          taxNumber: customer.getTaxNumber() ?? null,
          creditLimit: String(customer.getCreditLimit()),
          paymentTerms: customer.getPaymentTerms() ?? null,
          status: customer.getStatus(),
          contacts: customer.getContacts(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: customers.id,
          set: {
            legalName: customer.getLegalName(),
            displayName: customer.getDisplayName(),
            email: customer.getEmail(),
            phone: customer.getPhone() ?? null,
            billingAddress: customer.getBillingAddress(),
            shippingAddresses: customer.getShippingAddresses(),
            taxNumber: customer.getTaxNumber() ?? null,
            creditLimit: String(customer.getCreditLimit()),
            paymentTerms: customer.getPaymentTerms() ?? null,
            status: customer.getStatus(),
            contacts: customer.getContacts(),
            updatedAt: new Date(),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async listCustomers(params: {
    limit: number;
    offset: number;
  }): Promise<{ customers: Customer[]; total: number }> {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(customers)
        .where(sql`${customers.deletedAt} IS NULL`)
        .limit(params.limit)
        .offset(params.offset);

      const [totalCountRow] = await client
        .select({ value: count() })
        .from(customers)
        .where(sql`${customers.deletedAt} IS NULL`);

      return {
        customers: rows.map((r) => SalesMapper.toDomainCustomer(r)),
        total: totalCountRow?.value || 0,
      };
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findOrderById(id: string): Promise<SalesOrder | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(salesOrders)
        .where(and(eq(salesOrders.id, id), sql`${salesOrders.deletedAt} IS NULL`));
      if (!row) return null;

      const lineRows = await client
        .select()
        .from(salesOrderLines)
        .where(eq(salesOrderLines.salesOrderId, id));

      const lines = lineRows.map((l) => SalesMapper.toDomainSalesOrderLine(l));
      return SalesMapper.toDomainSalesOrder(row, lines);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findOrderByIdWithLock(id: string): Promise<SalesOrder | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(salesOrders)
        .where(and(eq(salesOrders.id, id), sql`${salesOrders.deletedAt} IS NULL`))
        .for('update');
      if (!row) return null;

      const lineRows = await client
        .select()
        .from(salesOrderLines)
        .where(eq(salesOrderLines.salesOrderId, id))
        .for('update');

      const lines = lineRows.map((l) => SalesMapper.toDomainSalesOrderLine(l));
      return SalesMapper.toDomainSalesOrder(row, lines);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async saveOrder(order: SalesOrder): Promise<void> {
    try {
      const client = getClient(db);
      const payment = order.getPayment();

      await client
        .insert(salesOrders)
        .values({
          id: order.getId(),
          orderNumber: order.getOrderNumber(),
          customerId: order.getCustomerId(),
          priority: order.getPriority(),
          orderSource: order.getOrderSource(),
          requestedShipDate: order.getRequestedShipDate() ?? null,
          promisedShipDate: order.getPromisedShipDate() ?? null,
          shippingMethod: order.getShippingMethod() ?? null,
          paymentStatus: payment.status,
          paymentMethod: payment.method ?? null,
          currency: payment.currency,
          paidAmount: String(payment.paidAmount),
          remainingAmount: String(payment.remainingAmount),
          paymentReference: payment.reference ?? null,
          totalAmount: String(order.getTotalAmount()),
          notes: order.getNotes() ?? null,
          status: order.getStatus(),
          shipmentId: order.getShipmentId() ?? null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: salesOrders.id,
          set: {
            priority: order.getPriority(),
            requestedShipDate: order.getRequestedShipDate() ?? null,
            promisedShipDate: order.getPromisedShipDate() ?? null,
            shippingMethod: order.getShippingMethod() ?? null,
            paymentStatus: payment.status,
            paymentMethod: payment.method ?? null,
            paidAmount: String(payment.paidAmount),
            remainingAmount: String(payment.remainingAmount),
            paymentReference: payment.reference ?? null,
            totalAmount: String(order.getTotalAmount()),
            notes: order.getNotes() ?? null,
            status: order.getStatus(),
            shipmentId: order.getShipmentId() ?? null,
            updatedAt: new Date(),
          },
        });

      // Synchronize Lines
      for (const line of order.getLines()) {
        await client
          .insert(salesOrderLines)
          .values({
            id: line.getId() ?? undefined, // Drizzle generates UUID if undefined or schema uses serial/uuid
            salesOrderId: order.getId(),
            productId: line.getProductId(),
            orderedQuantity: String(line.getOrderedQuantity()),
            allocatedQuantity: String(line.getAllocatedQuantity()),
            pickedQuantity: String(line.getPickedQuantity()),
            packedQuantity: String(line.getPackedQuantity()),
            shippedQuantity: String(line.getShippedQuantity()),
            returnedQuantity: String(line.getReturnedQuantity()),
            unitPrice: String(line.getUnitPrice()),
            discount: String(line.getDiscount()),
            tax: String(line.getTax()),
          })
          .onConflictDoUpdate({
            target: salesOrderLines.id,
            set: {
              orderedQuantity: String(line.getOrderedQuantity()),
              allocatedQuantity: String(line.getAllocatedQuantity()),
              pickedQuantity: String(line.getPickedQuantity()),
              packedQuantity: String(line.getPackedQuantity()),
              shippedQuantity: String(line.getShippedQuantity()),
              returnedQuantity: String(line.getReturnedQuantity()),
              unitPrice: String(line.getUnitPrice()),
              discount: String(line.getDiscount()),
              tax: String(line.getTax()),
            },
          });
      }
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async listOrders(params: {
    limit: number;
    offset: number;
  }): Promise<{ orders: SalesOrder[]; total: number }> {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(salesOrders)
        .where(sql`${salesOrders.deletedAt} IS NULL`)
        .limit(params.limit)
        .offset(params.offset);

      const [totalCountRow] = await client
        .select({ value: count() })
        .from(salesOrders)
        .where(sql`${salesOrders.deletedAt} IS NULL`);

      const orders: SalesOrder[] = [];
      for (const row of rows) {
        const lineRows = await client
          .select()
          .from(salesOrderLines)
          .where(eq(salesOrderLines.salesOrderId, row.id));
        const lines = lineRows.map((l) => SalesMapper.toDomainSalesOrderLine(l));
        orders.push(SalesMapper.toDomainSalesOrder(row, lines));
      }

      return { orders, total: totalCountRow?.value || 0 };
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async getOutstandingBalanceForCustomer(customerId: string): Promise<number> {
    try {
      const client = getClient(db);
      const rows = await client
        .select({
          totalAmount: salesOrders.totalAmount,
          paidAmount: salesOrders.paidAmount,
        })
        .from(salesOrders)
        .where(
          and(
            eq(salesOrders.customerId, customerId),
            notInArray(salesOrders.status, ['DELIVERED', 'CANCELLED', 'RETURNED']),
            sql`${salesOrders.deletedAt} IS NULL`
          )
        );

      let outstanding = 0;
      for (const row of rows) {
        outstanding += Number(row.totalAmount) - Number(row.paidAmount);
      }
      return outstanding;
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async saveAllocation(allocation: OrderAllocation): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(orderAllocations)
        .values({
          id: allocation.getId(),
          salesOrderId: allocation.getSalesOrderId(),
          salesOrderLineId: allocation.getSalesOrderLineId(),
          warehouseId: allocation.getWarehouseId(),
          reservationId: allocation.getReservationId(),
          pickListId: allocation.getPickListId() ?? null,
          allocatedQuantity: String(allocation.getAllocatedQuantity()),
          createdAt: allocation.getCreatedAt(),
        })
        .onConflictDoUpdate({
          target: orderAllocations.id,
          set: {
            pickListId: allocation.getPickListId() ?? null,
            allocatedQuantity: String(allocation.getAllocatedQuantity()),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findAllocationsByOrderId(orderId: string): Promise<OrderAllocation[]> {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(orderAllocations)
        .where(eq(orderAllocations.salesOrderId, orderId));
      return rows.map((r) => SalesMapper.toDomainAllocation(r));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async deleteAllocationsForOrder(orderId: string): Promise<void> {
    try {
      const client = getClient(db);
      await client.delete(orderAllocations).where(eq(orderAllocations.salesOrderId, orderId));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async saveHistory(
    salesOrderId: string,
    status: string,
    changedBy: string,
    notes?: string
  ): Promise<void> {
    try {
      const client = getClient(db);
      await client.insert(salesOrderHistory).values({
        salesOrderId,
        status,
        changedBy,
        notes: notes ?? null,
      });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async getHistory(
    salesOrderId: string
  ): Promise<{ status: string; changedBy: string; changedAt: string; notes?: string }[]> {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(salesOrderHistory)
        .where(eq(salesOrderHistory.salesOrderId, salesOrderId))
        .orderBy(salesOrderHistory.changedAt);
      return rows.map((r) => ({
        status: r.status,
        changedBy: r.changedBy,
        changedAt: r.changedAt.toISOString(),
        notes: r.notes ?? undefined,
      }));
    } catch (error) {
      mapDatabaseException(error);
    }
  }
}
