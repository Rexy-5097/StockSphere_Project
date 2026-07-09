import { SalesOrderLine } from './sales-order-line.entity.js';
import { Payment } from '../value-objects/pricing.vo.js';

export interface SalesOrderProps {
  id: string;
  orderNumber: string;
  customerId: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  orderSource: string;
  requestedShipDate?: Date;
  promisedShipDate?: Date;
  shippingMethod?: string;
  payment: Payment;
  totalAmount: number;
  notes?: string;
  status:
    | 'DRAFT'
    | 'CONFIRMED'
    | 'ALLOCATED'
    | 'PICKING'
    | 'PICKED'
    | 'PACKED'
    | 'SHIPPED'
    | 'DELIVERED'
    | 'ON_HOLD'
    | 'BACKORDERED'
    | 'PARTIALLY_SHIPPED'
    | 'CANCELLED'
    | 'RETURNED';
  shipmentId?: string;
  lines: SalesOrderLine[];
  createdAt?: Date;
  updatedAt?: Date;
}

export class SalesOrder {
  private readonly linesMap: Map<string, SalesOrderLine>;

  private constructor(private readonly props: SalesOrderProps) {
    if (!props.orderNumber || props.orderNumber.trim() === '') {
      throw new Error('Order number is required.');
    }
    this.linesMap = new Map();
    for (const line of props.lines) {
      this.linesMap.set(line.getProductId(), line);
    }
    this.recalculateTotal();
  }

  public static create(props: SalesOrderProps): SalesOrder {
    return new SalesOrder({
      ...props,
      status: props.status || 'DRAFT',
      createdAt: props.createdAt || new Date(),
      updatedAt: props.updatedAt || new Date(),
    });
  }

  public recalculateTotal(): void {
    let sum = 0;
    for (const line of this.getLines()) {
      sum += line.calculateSubtotal();
    }
    this.props.totalAmount = sum;
  }

  public getId(): string {
    return this.props.id;
  }

  public getOrderNumber(): string {
    return this.props.orderNumber;
  }

  public getCustomerId(): string {
    return this.props.customerId;
  }

  public getPriority(): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
    return this.props.priority;
  }

  public getOrderSource(): string {
    return this.props.orderSource;
  }

  public getRequestedShipDate(): Date | undefined {
    return this.props.requestedShipDate;
  }

  public getPromisedShipDate(): Date | undefined {
    return this.props.promisedShipDate;
  }

  public getShippingMethod(): string | undefined {
    return this.props.shippingMethod;
  }

  public getPayment(): Payment {
    return this.props.payment;
  }

  public getTotalAmount(): number {
    return this.props.totalAmount;
  }

  public getNotes(): string | undefined {
    return this.props.notes;
  }

  public getStatus():
    | 'DRAFT'
    | 'CONFIRMED'
    | 'ALLOCATED'
    | 'PICKING'
    | 'PICKED'
    | 'PACKED'
    | 'SHIPPED'
    | 'DELIVERED'
    | 'ON_HOLD'
    | 'BACKORDERED'
    | 'PARTIALLY_SHIPPED'
    | 'CANCELLED'
    | 'RETURNED' {
    return this.props.status;
  }

  public getShipmentId(): string | undefined {
    return this.props.shipmentId;
  }

  public getLines(): SalesOrderLine[] {
    return Array.from(this.linesMap.values());
  }

  public getLine(productId: string): SalesOrderLine | undefined {
    return this.linesMap.get(productId);
  }

  public getCreatedAt(): Date {
    return this.props.createdAt!;
  }

  public getUpdatedAt(): Date {
    return this.props.updatedAt!;
  }

  public confirm(): void {
    if (this.props.status !== 'DRAFT') {
      throw new Error('Only draft sales orders can be confirmed.');
    }
    this.props.status = 'CONFIRMED';
    this.props.updatedAt = new Date();
  }

  public allocate(): void {
    if (
      this.props.status !== 'CONFIRMED' &&
      this.props.status !== 'BACKORDERED' &&
      this.props.status !== 'ON_HOLD'
    ) {
      throw new Error('Order must be in CONFIRMED, BACKORDERED, or ON_HOLD state to allocate.');
    }

    // Verify if all lines are fully allocated
    const fullyAllocated = this.getLines().every(
      (l) => l.getAllocatedQuantity() === l.getOrderedQuantity()
    );
    const partiallyAllocated = this.getLines().some((l) => l.getAllocatedQuantity() > 0);

    if (fullyAllocated) {
      this.props.status = 'ALLOCATED';
    } else if (partiallyAllocated) {
      this.props.status = 'BACKORDERED'; // Partially allocated becomes backordered/partially-allocated
    } else {
      this.props.status = 'BACKORDERED';
    }
    this.props.updatedAt = new Date();
  }

  public startPicking(): void {
    if (this.props.status !== 'ALLOCATED' && this.props.status !== 'BACKORDERED') {
      throw new Error('Only allocated or backordered orders can enter picking.');
    }
    this.props.status = 'PICKING';
    this.props.updatedAt = new Date();
  }

  public completePicking(): void {
    if (this.props.status !== 'PICKING') {
      throw new Error('Only orders in PICKING status can be completed picking.');
    }
    this.props.status = 'PICKED';
    this.props.updatedAt = new Date();
  }

  public pack(shipmentId: string): void {
    if (this.props.status !== 'PICKED') {
      throw new Error('Only picked orders can be packed.');
    }
    this.props.shipmentId = shipmentId;
    this.props.status = 'PACKED';
    this.props.updatedAt = new Date();
  }

  public ship(): void {
    if (this.props.status !== 'PACKED') {
      throw new Error('Only packed orders can be shipped.');
    }
    this.props.status = 'SHIPPED';
    this.props.updatedAt = new Date();
  }

  public deliver(): void {
    if (this.props.status !== 'SHIPPED') {
      throw new Error('Only shipped orders can be delivered.');
    }
    this.props.status = 'DELIVERED';
    this.props.updatedAt = new Date();
  }

  public putOnHold(): void {
    if (
      this.props.status === 'SHIPPED' ||
      this.props.status === 'DELIVERED' ||
      this.props.status === 'CANCELLED'
    ) {
      throw new Error('Shipped, delivered, or cancelled orders cannot be put on hold.');
    }
    this.props.status = 'ON_HOLD';
    this.props.updatedAt = new Date();
  }

  public cancel(): void {
    if (
      this.props.status === 'SHIPPED' ||
      this.props.status === 'DELIVERED' ||
      this.props.status === 'CANCELLED'
    ) {
      throw new Error('Shipped, delivered, or cancelled orders cannot be cancelled.');
    }
    this.props.status = 'CANCELLED';
    this.props.updatedAt = new Date();
  }

  public recordPayment(amount: number, ref?: string): void {
    this.props.payment = this.props.payment.recordPayment(amount, ref);
    this.props.updatedAt = new Date();
  }
}
