import { GoodsReceiptLine } from './goods-receipt-line.entity.js';

export interface GoodsReceiptProps {
  id: string;
  purchaseOrderId: string;
  warehouseId: string; // Header-level warehouse selection
  userId: string;
  receiptNumber: string;
  receivedAt?: Date;
  lines: GoodsReceiptLine[];
}

export class GoodsReceipt {
  private readonly linesMap: Map<string, GoodsReceiptLine>;

  private constructor(private readonly props: GoodsReceiptProps) {
    if (!props.receiptNumber || props.receiptNumber.trim() === '') {
      throw new Error('Receipt number cannot be empty.');
    }
    if (!props.warehouseId || props.warehouseId.trim() === '') {
      throw new Error('Warehouse selection identifier is required.');
    }
    this.linesMap = new Map();
    for (const line of props.lines) {
      this.linesMap.set(line.getId(), line);
    }
  }

  public static create(props: GoodsReceiptProps): GoodsReceipt {
    return new GoodsReceipt({
      ...props,
      receivedAt: props.receivedAt || new Date(),
    });
  }

  public getId(): string {
    return this.props.id;
  }

  public getPurchaseOrderId(): string {
    return this.props.purchaseOrderId;
  }

  public getWarehouseId(): string {
    return this.props.warehouseId;
  }

  public getUserId(): string {
    return this.props.userId;
  }

  public getReceiptNumber(): string {
    return this.props.receiptNumber;
  }

  public getReceivedAt(): Date {
    return this.props.receivedAt!;
  }

  public getLines(): GoodsReceiptLine[] {
    return Array.from(this.linesMap.values());
  }
}
