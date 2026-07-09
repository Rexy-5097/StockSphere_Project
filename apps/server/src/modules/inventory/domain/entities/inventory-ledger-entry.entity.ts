export interface InventoryLedgerEntryProps {
  id: string;
  transactionTime: Date;
  productId: string;
  sourceLocationId?: string;
  destinationLocationId?: string;
  quantity: number;
  adjustmentReason: string; // RECEIPT, RELOCATION, ADJUSTMENT, VELOCITY
  userId?: string;
}

export class InventoryLedgerEntry {
  private constructor(private readonly props: InventoryLedgerEntryProps) {
    if (props.quantity <= 0) {
      throw new Error('Ledger entry quantity must be greater than zero.');
    }
  }

  public static create(props: InventoryLedgerEntryProps): InventoryLedgerEntry {
    return new InventoryLedgerEntry(props);
  }

  public getId(): string {
    return this.props.id;
  }

  public getTransactionTime(): Date {
    return this.props.transactionTime;
  }

  public getProductId(): string {
    return this.props.productId;
  }

  public getSourceLocationId(): string | undefined {
    return this.props.sourceLocationId;
  }

  public getDestinationLocationId(): string | undefined {
    return this.props.destinationLocationId;
  }

  public getQuantity(): number {
    return this.props.quantity;
  }

  public getAdjustmentReason(): string {
    return this.props.adjustmentReason;
  }

  public getUserId(): string | undefined {
    return this.props.userId;
  }
}
