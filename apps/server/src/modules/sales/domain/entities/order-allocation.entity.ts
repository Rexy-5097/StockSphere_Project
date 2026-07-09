export interface OrderAllocationProps {
  id: string;
  salesOrderId: string;
  salesOrderLineId: string;
  warehouseId: string;
  reservationId: string;
  pickListId?: string;
  allocatedQuantity: number;
  createdAt?: Date;
}

export class OrderAllocation {
  constructor(private readonly props: OrderAllocationProps) {
    if (props.allocatedQuantity <= 0) {
      throw new Error('Allocated quantity must be greater than zero.');
    }
  }

  public static create(props: OrderAllocationProps): OrderAllocation {
    return new OrderAllocation({
      ...props,
      createdAt: props.createdAt || new Date(),
    });
  }

  public getId(): string {
    return this.props.id;
  }

  public getSalesOrderId(): string {
    return this.props.salesOrderId;
  }

  public getSalesOrderLineId(): string {
    return this.props.salesOrderLineId;
  }

  public getWarehouseId(): string {
    return this.props.warehouseId;
  }

  public getReservationId(): string {
    return this.props.reservationId;
  }

  public getPickListId(): string | undefined {
    return this.props.pickListId;
  }

  public getAllocatedQuantity(): number {
    return this.props.allocatedQuantity;
  }

  public getCreatedAt(): Date {
    return this.props.createdAt!;
  }

  public associatePickList(pickListId: string): void {
    this.props.pickListId = pickListId;
  }
}
