import { PurchaseOrderLine } from './purchase-order-line.entity.js';
import { InvalidPurchaseOrderStatusTransitionException } from '../exceptions/purchase-domain.exception.js';

export type PurchaseOrderStatusType =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'PARTIALLY_RECEIVED'
  | 'COMPLETED'
  | 'CLOSED'
  | 'CANCELLED'
  | 'ON_HOLD'
  | 'EXPIRED';

export interface PurchaseOrderProps {
  id: string;
  supplierId: string;
  poNumber: string;
  status: PurchaseOrderStatusType;
  lines: PurchaseOrderLine[];
  preHoldStatus?: PurchaseOrderStatusType; // Stores status prior to going on hold
  createdAt?: Date;
  updatedAt?: Date;
}

export class PurchaseOrder {
  private readonly linesMap: Map<string, PurchaseOrderLine>;
  private statusHistory: {
    fromStatus: PurchaseOrderStatusType | null;
    toStatus: PurchaseOrderStatusType;
    remarks?: string;
    actionTime: Date;
  }[] = [];

  private constructor(private readonly props: PurchaseOrderProps) {
    if (!props.poNumber || props.poNumber.trim() === '') {
      throw new Error('Purchase order number cannot be empty.');
    }
    this.linesMap = new Map();
    for (const line of props.lines) {
      this.linesMap.set(line.getId(), line);
    }
  }

  public static create(props: PurchaseOrderProps): PurchaseOrder {
    return new PurchaseOrder({
      ...props,
      createdAt: props.createdAt || new Date(),
      updatedAt: props.updatedAt || new Date(),
    });
  }

  public getId(): string {
    return this.props.id;
  }

  public getSupplierId(): string {
    return this.props.supplierId;
  }

  public getPoNumber(): string {
    return this.props.poNumber;
  }

  public getStatus(): PurchaseOrderStatusType {
    return this.props.status;
  }

  public getPreHoldStatus(): PurchaseOrderStatusType | undefined {
    return this.props.preHoldStatus;
  }

  public getLines(): PurchaseOrderLine[] {
    return Array.from(this.linesMap.values());
  }

  public getLine(lineId: string): PurchaseOrderLine | undefined {
    return this.linesMap.get(lineId);
  }

  public getCreatedAt(): Date {
    return this.props.createdAt!;
  }

  public getUpdatedAt(): Date {
    return this.props.updatedAt!;
  }

  public getSubtotal(): number {
    return this.getLines().reduce((sum, line) => sum + line.getSubtotal(), 0);
  }

  public getTaxAmount(): number {
    return this.getLines().reduce((sum, line) => sum + line.getTaxAmount(), 0);
  }

  public getGrandTotal(): number {
    return this.getLines().reduce((sum, line) => sum + line.getTotal(), 0);
  }

  public getStatusHistory() {
    return this.statusHistory;
  }

  public addHistoryEntry(
    fromStatus: PurchaseOrderStatusType | null,
    toStatus: PurchaseOrderStatusType,
    remarks?: string
  ): void {
    this.statusHistory.push({
      fromStatus,
      toStatus,
      remarks,
      actionTime: new Date(),
    });
  }

  /**
   * Transition purchase order status enforcing business invariants.
   */
  public transitionTo(newStatus: PurchaseOrderStatusType, remarks?: string): void {
    const current = this.props.status;
    if (current === newStatus) return;

    // Terminal states cannot change
    if (current === 'CANCELLED' || current === 'REJECTED' || current === 'EXPIRED') {
      throw new InvalidPurchaseOrderStatusTransitionException(
        `Purchase order is in terminal state: ${current}`
      );
    }

    if (current === 'CLOSED' && newStatus !== 'APPROVED') {
      throw new InvalidPurchaseOrderStatusTransitionException(
        'Closed purchase orders can only transition to APPROVED via explicit reopening.'
      );
    }

    // Standard Transitions
    if (current === 'DRAFT') {
      if (newStatus !== 'SUBMITTED' && newStatus !== 'CANCELLED') {
        throw new InvalidPurchaseOrderStatusTransitionException(
          'Draft orders can only go to SUBMITTED or CANCELLED.'
        );
      }
    } else if (current === 'SUBMITTED') {
      if (newStatus !== 'APPROVED' && newStatus !== 'REJECTED' && newStatus !== 'CANCELLED') {
        throw new InvalidPurchaseOrderStatusTransitionException(
          'Submitted orders can only go to APPROVED, REJECTED, or CANCELLED.'
        );
      }
    } else if (current === 'APPROVED') {
      if (
        newStatus !== 'PARTIALLY_RECEIVED' &&
        newStatus !== 'COMPLETED' &&
        newStatus !== 'ON_HOLD' &&
        newStatus !== 'CANCELLED' &&
        newStatus !== 'EXPIRED'
      ) {
        throw new InvalidPurchaseOrderStatusTransitionException(
          'Approved orders can only transition to PARTIALLY_RECEIVED, COMPLETED, ON_HOLD, CANCELLED, or EXPIRED.'
        );
      }
    } else if (current === 'PARTIALLY_RECEIVED') {
      if (
        newStatus !== 'COMPLETED' &&
        newStatus !== 'ON_HOLD' &&
        newStatus !== 'CANCELLED' &&
        newStatus !== 'EXPIRED'
      ) {
        throw new InvalidPurchaseOrderStatusTransitionException(
          'Partially received orders can only transition to COMPLETED, ON_HOLD, CANCELLED, or EXPIRED.'
        );
      }
    } else if (current === 'ON_HOLD') {
      // Releasing hold
      if (newStatus !== this.props.preHoldStatus && newStatus !== 'CANCELLED') {
        throw new InvalidPurchaseOrderStatusTransitionException(
          'On-hold orders can only transition back to their pre-hold state or be CANCELLED.'
        );
      }
      this.props.preHoldStatus = undefined;
    } else if (current === 'COMPLETED') {
      if (newStatus !== 'CLOSED') {
        throw new InvalidPurchaseOrderStatusTransitionException(
          'Completed orders can only transition to CLOSED.'
        );
      }
    }

    // Handle going ON_HOLD
    if (newStatus === 'ON_HOLD') {
      this.props.preHoldStatus = current;
    }

    this.addHistoryEntry(current, newStatus, remarks);
    this.props.status = newStatus;
    this.props.updatedAt = new Date();
  }

  /**
   * Recalculates status based on line item execution.
   */
  public updateStatusFromLines(): void {
    const current = this.props.status;
    if (
      current === 'DRAFT' ||
      current === 'SUBMITTED' ||
      current === 'REJECTED' ||
      current === 'CANCELLED' ||
      current === 'ON_HOLD' ||
      current === 'EXPIRED' ||
      current === 'CLOSED'
    ) {
      return;
    }

    const lines = this.getLines();
    if (lines.length === 0) return;

    let allReceived = true;
    let someReceived = false;

    for (const line of lines) {
      const rec = line.getQuantityReceived();
      const ord = line.getQuantityOrdered();

      if (rec > 0) someReceived = true;
      if (rec < ord) allReceived = false;
    }

    if (allReceived) {
      this.transitionTo('COMPLETED', 'All lines fully received.');
    } else if (someReceived) {
      this.transitionTo('PARTIALLY_RECEIVED', 'Some lines received.');
    } else {
      this.transitionTo('APPROVED', 'Reset to approved (no lines received).');
    }
  }

  public updateLines(newLines: PurchaseOrderLine[]): void {
    if (this.props.status !== 'DRAFT') {
      throw new Error('Can only update lines in DRAFT status.');
    }
    this.linesMap.clear();
    for (const line of newLines) {
      this.linesMap.set(line.getId(), line);
    }
    this.props.updatedAt = new Date();
  }
}
