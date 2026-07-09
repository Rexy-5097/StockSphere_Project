import { InvalidSKUException } from '../exceptions/product-domain.exception.js';

export class SKU {
  private constructor(private readonly value: string) {
    this.validate(value);
  }

  public static from(value: string): SKU {
    return new SKU(value);
  }

  private validate(value: string): void {
    // Alphanumeric format check with optional dashes/underscores: e.g. PROD-OAT-MILK-1L
    const regex = /^[A-Z0-9_-]{4,50}$/i;
    if (!regex.test(value)) {
      throw new InvalidSKUException();
    }
  }

  public getValue(): string {
    return this.value;
  }

  public equals(other: SKU): boolean {
    return this.value.toUpperCase() === other.getValue().toUpperCase();
  }
}
