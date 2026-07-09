export interface StockReservationProps {
  id: string;
  stockItemId: string;
  productId: string;
  locationId: string;
  reservedQuantity: number;
  pickedQuantity: number;
  remainingQuantity: number;
  orderId?: string;
  pickListId?: string;
  reservedBy?: string;
  reservedAt: Date;
  expiresAt: Date;
  status: 'RESERVED' | 'PICKED' | 'SHIPPED' | 'RELEASED';
}

export class StockReservation {
  private constructor(private readonly props: StockReservationProps) {
    this.validate();
  }

  public static create(props: StockReservationProps): StockReservation {
    return new StockReservation(props);
  }

  private validate(): void {
    if (this.props.reservedQuantity <= 0) {
      throw new Error('Reserved quantity must be greater than zero.');
    }
    if (this.props.pickedQuantity < 0) {
      throw new Error('Picked quantity cannot be negative.');
    }
    if (this.props.remainingQuantity < 0) {
      throw new Error('Remaining quantity cannot be negative.');
    }
    if (this.props.expiresAt <= this.props.reservedAt) {
      throw new Error('Expiration date must be after the reservation date.');
    }
  }

  public getId(): string {
    return this.props.id;
  }

  public getStockItemId(): string {
    return this.props.stockItemId;
  }

  public getProductId(): string {
    return this.props.productId;
  }

  public getLocationId(): string {
    return this.props.locationId;
  }

  public getReservedQuantity(): number {
    return this.props.reservedQuantity;
  }

  public getPickedQuantity(): number {
    return this.props.pickedQuantity;
  }

  public getRemainingQuantity(): number {
    return this.props.remainingQuantity;
  }

  public getOrderId(): string | undefined {
    return this.props.orderId;
  }

  public getPickListId(): string | undefined {
    return this.props.pickListId;
  }

  public getReservedBy(): string | undefined {
    return this.props.reservedBy;
  }

  public getReservedAt(): Date {
    return this.props.reservedAt;
  }

  public getExpiresAt(): Date {
    return this.props.expiresAt;
  }

  public getStatus(): 'RESERVED' | 'PICKED' | 'SHIPPED' | 'RELEASED' {
    return this.props.status;
  }

  public isExpired(now: Date = new Date()): boolean {
    return this.props.status === 'RESERVED' && now > this.props.expiresAt;
  }

  public recordPick(qty: number): void {
    if (this.props.status !== 'RESERVED') {
      throw new Error('Reservation is not in RESERVED status.');
    }
    if (qty <= 0) {
      throw new Error('Pick quantity must be greater than zero.');
    }
    if (this.props.pickedQuantity + qty > this.props.reservedQuantity) {
      throw new Error('Pick quantity exceeds reserved quantity limit.');
    }

    this.props.pickedQuantity += qty;
    this.props.remainingQuantity = this.props.reservedQuantity - this.props.pickedQuantity;

    if (this.props.remainingQuantity === 0) {
      this.props.status = 'PICKED';
    }
  }

  public ship(_qty: number): void {
    if (this.props.status !== 'PICKED' && this.props.status !== 'RESERVED') {
      throw new Error('Only active RESERVED or PICKED reservations can be shipped.');
    }
    this.props.status = 'SHIPPED';
  }

  public release(): void {
    if (this.props.status === 'SHIPPED' || this.props.status === 'RELEASED') {
      throw new Error('Shipped or released reservations cannot be released.');
    }
    this.props.status = 'RELEASED';
    this.props.remainingQuantity = 0;
  }

  public associatePickList(pickListId: string): void {
    this.props.pickListId = pickListId;
  }
}
