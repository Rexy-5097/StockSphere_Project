import { NegativeStockException } from '../exceptions/inventory-domain.exception.js';

export interface StockItemProps {
  id: string;
  locationId: string;
  productId: string;
  quantity: number;
  lotNumber?: string;
  serialNumber?: string;
  receivedDate?: Date;
}

export class StockItem {
  private constructor(private readonly props: StockItemProps) {
    if (props.quantity < 0) {
      throw new NegativeStockException();
    }
  }

  public static create(props: StockItemProps): StockItem {
    return new StockItem({
      ...props,
      receivedDate: props.receivedDate || new Date(),
    });
  }

  public getId(): string {
    return this.props.id;
  }

  public getLocationId(): string {
    return this.props.locationId;
  }

  public getProductId(): string {
    return this.props.productId;
  }

  public getQuantity(): number {
    return this.props.quantity;
  }

  public getLotNumber(): string | undefined {
    return this.props.lotNumber;
  }

  public getSerialNumber(): string | undefined {
    return this.props.serialNumber;
  }

  public getReceivedDate(): Date {
    return this.props.receivedDate!;
  }

  /**
   * Increases the stock quantity.
   */
  public add(qty: number): void {
    if (qty <= 0) {
      throw new Error('Quantity to add must be greater than zero.');
    }
    this.props.quantity += qty;
  }

  /**
   * Decreases the stock quantity, enforcing the non-negative invariant.
   */
  public deduct(qty: number): void {
    if (qty <= 0) {
      throw new Error('Quantity to deduct must be greater than zero.');
    }
    if (this.props.quantity - qty < 0) {
      throw new NegativeStockException();
    }
    this.props.quantity -= qty;
  }

  /**
   * Directly sets/adjusts the stock quantity (for cycle counts/physical audits).
   */
  public adjust(qty: number): void {
    if (qty < 0) {
      throw new NegativeStockException();
    }
    this.props.quantity = qty;
  }
}
