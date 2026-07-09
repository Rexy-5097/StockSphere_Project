export interface ReturnLineProps {
  id: string;
  productId: string;
  quantity: number;
  reason: string;
  inspectionResult?: 'GOOD' | 'DAMAGED' | 'QUARANTINE';
  disposition?: 'RESTOCK' | 'SCRAP' | 'RETURN_TO_SUPPLIER';
  refundStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface ReturnRequestProps {
  id: string;
  salesOrderId: string;
  returnNumber: string;
  status: 'REQUESTED' | 'INSPECTED' | 'COMPLETED' | 'CANCELLED';
  requestedAt: Date;
  lines: ReturnLineProps[];
}

export class ReturnRequest {
  constructor(private readonly props: ReturnRequestProps) {
    if (!props.returnNumber || props.returnNumber.trim() === '') {
      throw new Error('Return number is required.');
    }
  }

  public static create(props: ReturnRequestProps): ReturnRequest {
    return new ReturnRequest({
      ...props,
      status: props.status || 'REQUESTED',
      requestedAt: props.requestedAt || new Date(),
    });
  }

  public getId(): string {
    return this.props.id;
  }

  public getSalesOrderId(): string {
    return this.props.salesOrderId;
  }

  public getReturnNumber(): string {
    return this.props.returnNumber;
  }

  public getStatus(): 'REQUESTED' | 'INSPECTED' | 'COMPLETED' | 'CANCELLED' {
    return this.props.status;
  }

  public getRequestedAt(): Date {
    return this.props.requestedAt;
  }

  public getLines(): ReturnLineProps[] {
    return this.props.lines;
  }
}
