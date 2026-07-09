export interface PickTaskProps {
  id: string;
  pickListId: string;
  productId: string;
  sourceLocationId: string;
  quantity: number;
  quantityPicked: number;
  status: 'PENDING' | 'PICKED' | 'CANCELLED';
  lotNumber?: string;
  reservationId: string;
  assignedTo?: string;
  startedAt?: Date;
  completedAt?: Date;
  duration?: number; // seconds
}

export class PickTask {
  private constructor(private readonly props: PickTaskProps) {
    this.validate();
  }

  public static create(props: PickTaskProps): PickTask {
    return new PickTask({
      ...props,
      quantityPicked: props.quantityPicked ?? 0,
      status: props.status || 'PENDING',
    });
  }

  private validate(): void {
    if (this.props.quantity <= 0) {
      throw new Error('Pick task quantity must be greater than zero.');
    }
    if (this.props.quantityPicked < 0) {
      throw new Error('Quantity picked cannot be negative.');
    }
  }

  public getId(): string {
    return this.props.id;
  }

  public getPickListId(): string {
    return this.props.pickListId;
  }

  public getProductId(): string {
    return this.props.productId;
  }

  public getSourceLocationId(): string {
    return this.props.sourceLocationId;
  }

  public getQuantity(): number {
    return this.props.quantity;
  }

  public getQuantityPicked(): number {
    return this.props.quantityPicked;
  }

  public getStatus(): 'PENDING' | 'PICKED' | 'CANCELLED' {
    return this.props.status;
  }

  public getLotNumber(): string | undefined {
    return this.props.lotNumber;
  }

  public getReservationId(): string {
    return this.props.reservationId;
  }

  public getAssignedTo(): string | undefined {
    return this.props.assignedTo;
  }

  public getStartedAt(): Date | undefined {
    return this.props.startedAt;
  }

  public getCompletedAt(): Date | undefined {
    return this.props.completedAt;
  }

  public getDuration(): number | undefined {
    return this.props.duration;
  }

  public assignTo(operatorId: string): void {
    this.props.assignedTo = operatorId;
    this.props.startedAt = new Date();
  }

  public complete(qtyPicked: number): void {
    if (this.props.status !== 'PENDING') {
      throw new Error('Pick task is not pending.');
    }
    if (qtyPicked <= 0) {
      throw new Error('Quantity picked must be positive.');
    }
    if (qtyPicked > this.props.quantity) {
      throw new Error('Quantity picked cannot exceed task quantity limit.');
    }

    this.props.quantityPicked = qtyPicked;
    this.props.status = 'PICKED';
    this.props.completedAt = new Date();

    if (this.props.startedAt) {
      this.props.duration = Math.max(
        0,
        Math.floor((this.props.completedAt.getTime() - this.props.startedAt.getTime()) / 1000)
      );
    }
  }

  public cancel(): void {
    if (this.props.status !== 'PENDING') {
      throw new Error('Only pending pick tasks can be cancelled.');
    }
    this.props.status = 'CANCELLED';
  }
}
