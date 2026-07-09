export interface CartonProps {
  id: string;
  shipmentId: string;
  cartonNumber: string;
  barcode: string;
  labelUrl?: string;
  sealNumber?: string;
  length: number;
  width: number;
  height: number;
  weight: number;
  contents: { productId: string; quantity: number }[];
}

export class Carton {
  private constructor(private readonly props: CartonProps) {
    this.validate();
  }

  public static create(props: CartonProps): Carton {
    return new Carton(props);
  }

  private validate(): void {
    if (!this.props.cartonNumber || this.props.cartonNumber.trim() === '') {
      throw new Error('Carton number is required.');
    }
    if (!this.props.barcode || this.props.barcode.trim() === '') {
      throw new Error('Carton barcode is required.');
    }
    if (this.props.length <= 0 || this.props.width <= 0 || this.props.height <= 0) {
      throw new Error('Carton dimensions must be greater than zero.');
    }
    if (this.props.weight <= 0) {
      throw new Error('Carton weight must be greater than zero.');
    }
    if (this.props.contents.length === 0) {
      throw new Error('Carton must contain at least one product content line.');
    }
  }

  public getId(): string {
    return this.props.id;
  }

  public getShipmentId(): string {
    return this.props.shipmentId;
  }

  public getCartonNumber(): string {
    return this.props.cartonNumber;
  }

  public getBarcode(): string {
    return this.props.barcode;
  }

  public getLabelUrl(): string | undefined {
    return this.props.labelUrl;
  }

  public getSealNumber(): string | undefined {
    return this.props.sealNumber;
  }

  public getLength(): number {
    return this.props.length;
  }

  public getWidth(): number {
    return this.props.width;
  }

  public getHeight(): number {
    return this.props.height;
  }

  public getWeight(): number {
    return this.props.weight;
  }

  public getContents(): { productId: string; quantity: number }[] {
    return this.props.contents;
  }
}
