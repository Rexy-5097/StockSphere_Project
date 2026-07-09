export type ReceivedConditionType = 'GOOD' | 'DAMAGED' | 'QUARANTINE' | 'RETURNED';

export interface GoodsReceiptLineProps {
  id: string;
  goodsReceiptId: string;
  purchaseOrderLineId: string;
  quantityReceived: number;
  locationId: string; // Line-level location routing
  lotNumber?: string;
  serialNumber?: string;
  receivedCondition: ReceivedConditionType;
}

export class GoodsReceiptLine {
  private constructor(private readonly props: GoodsReceiptLineProps) {
    if (props.quantityReceived <= 0) {
      throw new Error('Quantity received must be greater than zero.');
    }
    if (!props.locationId || props.locationId.trim() === '') {
      throw new Error('Location assignment identifier is required.');
    }
  }

  public static create(props: GoodsReceiptLineProps): GoodsReceiptLine {
    return new GoodsReceiptLine({
      ...props,
      receivedCondition: props.receivedCondition || 'GOOD',
    });
  }

  public getId(): string {
    return this.props.id;
  }

  public getGoodsReceiptId(): string {
    return this.props.goodsReceiptId;
  }

  public getPurchaseOrderLineId(): string {
    return this.props.purchaseOrderLineId;
  }

  public getQuantityReceived(): number {
    return this.props.quantityReceived;
  }

  public getLocationId(): string {
    return this.props.locationId;
  }

  public getLotNumber(): string | undefined {
    return this.props.lotNumber;
  }

  public getSerialNumber(): string | undefined {
    return this.props.serialNumber;
  }

  public getReceivedCondition(): ReceivedConditionType {
    return this.props.receivedCondition;
  }
}
