export class Money {
  constructor(
    public readonly amount: number,
    public readonly currency: string = 'USD'
  ) {
    if (amount < 0) {
      throw new Error('Money amount cannot be negative.');
    }
  }

  public add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.amount + other.amount, this.currency);
  }

  public subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(Math.max(0, this.amount - other.amount), this.currency);
  }

  private assertSameCurrency(other: Money): void {
    if (this.currency !== other.currency) {
      throw new Error(`Currency mismatch: ${this.currency} vs ${other.currency}`);
    }
  }
}

export class Payment {
  constructor(
    public readonly status: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID',
    public readonly method?: string,
    public readonly currency: string = 'USD',
    public readonly paidAmount: number = 0,
    public readonly remainingAmount: number = 0,
    public readonly reference?: string
  ) {}

  public recordPayment(amount: number, ref?: string): Payment {
    const newPaid = this.paidAmount + amount;
    const newRemaining = Math.max(0, this.remainingAmount - amount);
    const newStatus = newRemaining === 0 ? 'PAID' : 'PARTIALLY_PAID';
    return new Payment(
      newStatus,
      this.method,
      this.currency,
      newPaid,
      newRemaining,
      ref || this.reference
    );
  }
}
