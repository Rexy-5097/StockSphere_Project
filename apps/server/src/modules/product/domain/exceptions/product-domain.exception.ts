export class ProductDomainException extends Error {
  constructor(
    public code: string,
    message: string
  ) {
    super(message);
    this.name = 'ProductDomainException';
  }
}

export class InvalidSKUException extends ProductDomainException {
  constructor(message = 'Provided SKU does not match alphanumeric catalog guidelines.') {
    super('INVALID_SKU_FORMAT', message);
  }
}
