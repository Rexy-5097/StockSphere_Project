export class InventoryDomainException extends Error {
  constructor(
    public code: string,
    message: string
  ) {
    super(message);
    this.name = 'InventoryDomainException';
  }
}

export class NegativeStockException extends InventoryDomainException {
  constructor(message = 'Inventory quantity cannot fall below zero.') {
    super('NEGATIVE_STOCK', message);
  }
}
