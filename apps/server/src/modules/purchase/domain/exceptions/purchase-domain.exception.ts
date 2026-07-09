export class PurchaseDomainException extends Error {
  constructor(
    public code: string,
    message: string
  ) {
    super(message);
    this.name = 'PurchaseDomainException';
  }
}

export class InvalidPurchaseOrderStatusTransitionException extends PurchaseDomainException {
  constructor(message = 'Target status transition violates purchase order lifecycle guidelines.') {
    super('INVALID_PO_STATUS_TRANSITION', message);
  }
}

export class InactiveSupplierException extends PurchaseDomainException {
  constructor(message = 'Supplier is inactive and cannot perform this operation.') {
    super('INACTIVE_SUPPLIER', message);
  }
}

export class DuplicateReceiptException extends PurchaseDomainException {
  constructor(message = 'Goods receipt with this receipt number has already been processed.') {
    super('DUPLICATE_RECEIPT', message);
  }
}

export class OverReceivingException extends PurchaseDomainException {
  constructor(message = 'Over-receiving purchase order line limits is prohibited.') {
    super('OVER_RECEIVING', message);
  }
}

export class InvalidPurchaseOrderStateException extends PurchaseDomainException {
  constructor(
    message = 'Goods check-in requires purchase order to be in APPROVED or PARTIALLY_RECEIVED status.'
  ) {
    super('INVALID_PO_STATE', message);
  }
}

export class SupplierCodeInvalidException extends PurchaseDomainException {
  constructor(message = 'Supplier code format is invalid. Must match SUP-XXXXXX format.') {
    super('INVALID_SUPPLIER_CODE', message);
  }
}
