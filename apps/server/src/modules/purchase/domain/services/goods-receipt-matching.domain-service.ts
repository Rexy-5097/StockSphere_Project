import { PurchaseOrder } from '../entities/purchase-order.entity.js';
import { GoodsReceipt } from '../entities/goods-receipt.entity.js';
import {
  InvalidPurchaseOrderStateException,
  OverReceivingException,
} from '../exceptions/purchase-domain.exception.js';

export class GoodsReceiptMatchingDomainService {
  /**
   * Matches checking quantities in the Goods Receipt to the Purchase Order lines,
   * updates quantities received, and transitions the PO lifecycle status.
   */
  public processReceipt(purchaseOrder: PurchaseOrder, receipt: GoodsReceipt): void {
    if (purchaseOrder.getId() !== receipt.getPurchaseOrderId()) {
      throw new Error('Receipt does not match the target Purchase Order identifier.');
    }

    const currentStatus = purchaseOrder.getStatus();
    if (currentStatus !== 'APPROVED' && currentStatus !== 'PARTIALLY_RECEIVED') {
      throw new InvalidPurchaseOrderStateException();
    }

    const receiptLines = receipt.getLines();
    if (receiptLines.length === 0) {
      throw new Error('Cannot process an empty goods receipt.');
    }

    for (const receiptLine of receiptLines) {
      const poLineId = receiptLine.getPurchaseOrderLineId();
      const poLine = purchaseOrder.getLine(poLineId);

      if (!poLine) {
        throw new Error(`Receipt line targets invalid purchase line identifier: ${poLineId}`);
      }

      // Check if this receipt would cause over-receiving
      const currentReceived = poLine.getQuantityReceived();
      const ordered = poLine.getQuantityOrdered();
      const adding = receiptLine.getQuantityReceived();

      if (currentReceived + adding > ordered) {
        throw new OverReceivingException(
          `Line ${poLineId} over-receiving: currently received ${currentReceived}, trying to add ${adding}, but ordered only ${ordered}.`
        );
      }

      // Increment received quantity
      poLine.registerReceipt(adding);
    }

    // Refresh overall purchase order status based on updated received quantities
    purchaseOrder.updateStatusFromLines();
  }
}
