export interface PurchaseOrderLineProps {
  id: string;
  purchaseOrderId: string;
  productId: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: number;
  receivedCost?: number;
  taxRate?: number; // e.g. 0.10 for 10%
  discount?: number; // Flat discount
  uom: string; // e.g. PCS, BOX
  currency?: string; // e.g. USD
  supplierSku?: string;
  manufacturerSku?: string;
  expectedDelivery?: Date;
  remarks?: string;
}

export class PurchaseOrderLine {
  private constructor(private readonly props: PurchaseOrderLineProps) {
    this.validate();
  }

  public static create(props: PurchaseOrderLineProps): PurchaseOrderLine {
    return new PurchaseOrderLine({
      ...props,
      receivedCost: props.receivedCost ?? 0,
      taxRate: props.taxRate ?? 0,
      discount: props.discount ?? 0,
      currency: props.currency || 'USD',
    });
  }

  private validate(): void {
    if (this.props.quantityOrdered <= 0) {
      throw new Error('Quantity ordered must be greater than zero.');
    }
    if (this.props.quantityReceived < 0) {
      throw new Error('Quantity received cannot be negative.');
    }
    if (this.props.unitCost < 0) {
      throw new Error('Unit cost cannot be negative.');
    }
    if (this.props.discount !== undefined && this.props.discount < 0) {
      throw new Error('Discount cannot be negative.');
    }
    if (this.props.taxRate !== undefined && (this.props.taxRate < 0 || this.props.taxRate > 2)) {
      throw new Error('Tax rate must be between 0 and 200%.');
    }
  }

  public getId(): string {
    return this.props.id;
  }

  public getPurchaseOrderId(): string {
    return this.props.purchaseOrderId;
  }

  public getProductId(): string {
    return this.props.productId;
  }

  public getQuantityOrdered(): number {
    return this.props.quantityOrdered;
  }

  public getQuantityReceived(): number {
    return this.props.quantityReceived;
  }

  public getUnitCost(): number {
    return this.props.unitCost;
  }

  public getReceivedCost(): number {
    return this.props.receivedCost!;
  }

  public getTaxRate(): number {
    return this.props.taxRate!;
  }

  public getDiscount(): number {
    return this.props.discount!;
  }

  public getUom(): string {
    return this.props.uom;
  }

  public getCurrency(): string {
    return this.props.currency!;
  }

  public getSupplierSku(): string | undefined {
    return this.props.supplierSku;
  }

  public getManufacturerSku(): string | undefined {
    return this.props.manufacturerSku;
  }

  public getExpectedDelivery(): Date | undefined {
    return this.props.expectedDelivery;
  }

  public getRemarks(): string | undefined {
    return this.props.remarks;
  }

  /**
   * Recalculates line totals.
   */
  public getSubtotal(): number {
    return this.props.unitCost * this.props.quantityOrdered - this.getDiscount();
  }

  public getTaxAmount(): number {
    return this.getSubtotal() * this.getTaxRate();
  }

  public getTotal(): number {
    return this.getSubtotal() + this.getTaxAmount();
  }

  /**
   * Updates line details.
   */
  public update(
    updates: Partial<
      Omit<PurchaseOrderLineProps, 'id' | 'purchaseOrderId' | 'productId' | 'quantityReceived'>
    >
  ): void {
    Object.assign(this.props, updates);
    this.validate();
  }

  /**
   * Updates received quantity.
   */
  public registerReceipt(qty: number): void {
    if (qty <= 0) {
      throw new Error('Receipt quantity must be greater than zero.');
    }
    if (this.props.quantityReceived + qty > this.props.quantityOrdered) {
      throw new Error('Over-receiving line limits is prohibited.');
    }
    this.props.quantityReceived += qty;
    // Set received cost as proportional unit cost
    this.props.receivedCost = (this.props.receivedCost || 0) + this.props.unitCost * qty;
  }
}
