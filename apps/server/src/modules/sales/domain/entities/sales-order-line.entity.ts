export interface SalesOrderLineProps {
  id?: string;
  productId: string;
  orderedQuantity: number;
  allocatedQuantity: number;
  pickedQuantity: number;
  packedQuantity: number;
  shippedQuantity: number;
  returnedQuantity: number;
  unitPrice: number;
  discount: number; // percentage e.g. 0.10 for 10%
  tax: number; // percentage e.g. 0.05 for 5%
}

export class SalesOrderLine {
  private constructor(private readonly props: SalesOrderLineProps) {
    this.validate();
  }

  public static create(props: SalesOrderLineProps): SalesOrderLine {
    return new SalesOrderLine({
      ...props,
      allocatedQuantity: props.allocatedQuantity ?? 0,
      pickedQuantity: props.pickedQuantity ?? 0,
      packedQuantity: props.packedQuantity ?? 0,
      shippedQuantity: props.shippedQuantity ?? 0,
      returnedQuantity: props.returnedQuantity ?? 0,
    });
  }

  private validate(): void {
    if (this.props.orderedQuantity <= 0) {
      throw new Error('Ordered quantity must be greater than zero.');
    }
    if (this.props.unitPrice < 0) {
      throw new Error('Unit price cannot be negative.');
    }
    if (this.props.discount < 0 || this.props.discount > 1) {
      throw new Error('Discount percentage must be between 0 and 1.');
    }
    if (this.props.tax < 0 || this.props.tax > 1) {
      throw new Error('Tax percentage must be between 0 and 1.');
    }

    // Quantities limit checks
    if (this.props.allocatedQuantity > this.props.orderedQuantity) {
      throw new Error('Allocated quantity cannot exceed ordered quantity.');
    }
    if (this.props.pickedQuantity > this.props.allocatedQuantity) {
      throw new Error('Picked quantity cannot exceed allocated quantity.');
    }
    if (this.props.packedQuantity > this.props.pickedQuantity) {
      throw new Error('Packed quantity cannot exceed picked quantity.');
    }
    if (this.props.shippedQuantity > this.props.packedQuantity) {
      throw new Error('Shipped quantity cannot exceed packed quantity.');
    }
    if (this.props.returnedQuantity > this.props.shippedQuantity) {
      throw new Error('Returned quantity cannot exceed shipped quantity.');
    }
  }

  public getId(): string | undefined {
    return this.props.id;
  }

  public getProductId(): string {
    return this.props.productId;
  }

  public getOrderedQuantity(): number {
    return this.props.orderedQuantity;
  }

  public getAllocatedQuantity(): number {
    return this.props.allocatedQuantity;
  }

  public getPickedQuantity(): number {
    return this.props.pickedQuantity;
  }

  public getPackedQuantity(): number {
    return this.props.packedQuantity;
  }

  public getShippedQuantity(): number {
    return this.props.shippedQuantity;
  }

  public getReturnedQuantity(): number {
    return this.props.returnedQuantity;
  }

  public getUnitPrice(): number {
    return this.props.unitPrice;
  }

  public getDiscount(): number {
    return this.props.discount;
  }

  public getTax(): number {
    return this.props.tax;
  }

  public calculateSubtotal(): number {
    const discounted = this.props.unitPrice * (1 - this.props.discount);
    const taxed = discounted * (1 + this.props.tax);
    return taxed * this.props.orderedQuantity;
  }

  public allocate(qty: number): void {
    if (this.props.allocatedQuantity + qty > this.props.orderedQuantity) {
      throw new Error('Allocation exceeds ordered quantity limit.');
    }
    this.props.allocatedQuantity += qty;
    this.validate();
  }

  public recordPick(qty: number): void {
    if (this.props.pickedQuantity + qty > this.props.allocatedQuantity) {
      throw new Error('Pick quantity exceeds allocated quantity limit.');
    }
    this.props.pickedQuantity += qty;
    this.validate();
  }

  public recordPack(qty: number): void {
    if (this.props.packedQuantity + qty > this.props.pickedQuantity) {
      throw new Error('Pack quantity exceeds picked quantity limit.');
    }
    this.props.packedQuantity += qty;
    this.validate();
  }

  public recordShip(qty: number): void {
    if (this.props.shippedQuantity + qty > this.props.packedQuantity) {
      throw new Error('Ship quantity exceeds packed quantity limit.');
    }
    this.props.shippedQuantity += qty;
    this.validate();
  }

  public recordReturn(qty: number): void {
    if (this.props.returnedQuantity + qty > this.props.shippedQuantity) {
      throw new Error('Returned quantity exceeds shipped quantity limit.');
    }
    this.props.returnedQuantity += qty;
    this.validate();
  }
}
