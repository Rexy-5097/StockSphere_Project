import { Customer } from '../entities/customer.entity.js';
import { SalesOrder } from '../entities/sales-order.entity.js';
import { OrderAllocation } from '../entities/order-allocation.entity.js';

export interface ISalesRepository {
  // Customers
  findCustomerById(id: string): Promise<Customer | null>;
  findCustomerByIdWithLock(id: string): Promise<Customer | null>;
  saveCustomer(customer: Customer): Promise<void>;
  listCustomers(params: {
    limit: number;
    offset: number;
  }): Promise<{ customers: Customer[]; total: number }>;

  // Sales Orders
  findOrderById(id: string): Promise<SalesOrder | null>;
  findOrderByIdWithLock(id: string): Promise<SalesOrder | null>;
  saveOrder(order: SalesOrder): Promise<void>;
  listOrders(params: {
    limit: number;
    offset: number;
  }): Promise<{ orders: SalesOrder[]; total: number }>;
  getOutstandingBalanceForCustomer(customerId: string): Promise<number>;

  // Order Allocations
  saveAllocation(allocation: OrderAllocation): Promise<void>;
  findAllocationsByOrderId(orderId: string): Promise<OrderAllocation[]>;
  deleteAllocationsForOrder(orderId: string): Promise<void>;

  // Audit Log
  saveHistory(
    salesOrderId: string,
    status: string,
    changedBy: string,
    notes?: string
  ): Promise<void>;
  getHistory(
    salesOrderId: string
  ): Promise<{ status: string; changedBy: string; changedAt: string; notes?: string }[]>;
}
