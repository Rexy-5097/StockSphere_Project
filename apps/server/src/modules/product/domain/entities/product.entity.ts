import { SKU } from '../value-objects/sku.js';

export interface ProductProps {
  id: string;
  categoryId: string;
  sku: SKU;
  name: string;
  uom: string; // EACH, CASE, PALLET
  unitVolume: number;
  unitWeight: number;
}

export class Product {
  private constructor(private readonly props: ProductProps) {
    if (!props.name || props.name.trim() === '') {
      throw new Error('Product name cannot be empty.');
    }
    if (props.unitVolume <= 0 || props.unitWeight <= 0) {
      throw new Error('Product volume and weight must be greater than zero.');
    }
  }

  public static create(props: ProductProps): Product {
    return new Product(props);
  }

  public getId(): string {
    return this.props.id;
  }

  public getCategoryId(): string {
    return this.props.categoryId;
  }

  public getSku(): SKU {
    return this.props.sku;
  }

  public getName(): string {
    return this.props.name;
  }

  public getUom(): string {
    return this.props.uom;
  }

  public getUnitVolume(): number {
    return this.props.unitVolume;
  }

  public getUnitWeight(): number {
    return this.props.unitWeight;
  }

  public updateCategoryId(categoryId: string): void {
    if (!categoryId || categoryId.trim() === '') {
      throw new Error('Category ID cannot be empty.');
    }
    this.props.categoryId = categoryId;
  }

  public updateName(name: string): void {
    if (!name || name.trim() === '') {
      throw new Error('Product name cannot be empty.');
    }
    this.props.name = name;
  }

  public updateUom(uom: string): void {
    if (!uom || uom.trim() === '') {
      throw new Error('UOM cannot be empty.');
    }
    this.props.uom = uom;
  }

  public updateDimensions(unitVolume: number, unitWeight: number): void {
    if (unitVolume <= 0 || unitWeight <= 0) {
      throw new Error('Product volume and weight must be greater than zero.');
    }
    this.props.unitVolume = unitVolume;
    this.props.unitWeight = unitWeight;
  }
}
