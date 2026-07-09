export interface CustomerProps {
  id: string;
  customerCode: string;
  legalName: string;
  displayName: string;
  email: string;
  phone?: string;
  billingAddress: Record<string, unknown>;
  shippingAddresses: Record<string, unknown>[];
  taxNumber?: string;
  creditLimit: number;
  paymentTerms?: string;
  status: 'ACTIVE' | 'INACTIVE';
  contacts: Record<string, unknown>[];
  createdAt?: Date;
  updatedAt?: Date;
}

export class Customer {
  private constructor(private readonly props: CustomerProps) {
    this.validate();
  }

  public static create(props: CustomerProps): Customer {
    return new Customer({
      ...props,
      createdAt: props.createdAt || new Date(),
      updatedAt: props.updatedAt || new Date(),
    });
  }

  private validate(): void {
    if (!this.props.customerCode || this.props.customerCode.trim() === '') {
      throw new Error('Customer code is required.');
    }
    if (!this.props.legalName || this.props.legalName.trim() === '') {
      throw new Error('Legal name is required.');
    }
    if (this.props.creditLimit < 0) {
      throw new Error('Customer credit limit cannot be negative.');
    }
  }

  public getId(): string {
    return this.props.id;
  }

  public getCustomerCode(): string {
    return this.props.customerCode;
  }

  public getLegalName(): string {
    return this.props.legalName;
  }

  public getDisplayName(): string {
    return this.props.displayName;
  }

  public getEmail(): string {
    return this.props.email;
  }

  public getPhone(): string | undefined {
    return this.props.phone;
  }

  public getBillingAddress(): Record<string, unknown> {
    return this.props.billingAddress;
  }

  public getShippingAddresses(): Record<string, unknown>[] {
    return this.props.shippingAddresses;
  }

  public getTaxNumber(): string | undefined {
    return this.props.taxNumber;
  }

  public getCreditLimit(): number {
    return this.props.creditLimit;
  }

  public getPaymentTerms(): string | undefined {
    return this.props.paymentTerms;
  }

  public getStatus(): 'ACTIVE' | 'INACTIVE' {
    return this.props.status;
  }

  public getContacts(): Record<string, unknown>[] {
    return this.props.contacts;
  }

  public getCreatedAt(): Date {
    return this.props.createdAt!;
  }

  public getUpdatedAt(): Date {
    return this.props.updatedAt!;
  }

  public deactivate(): void {
    this.props.status = 'INACTIVE';
    this.props.updatedAt = new Date();
  }

  public activate(): void {
    this.props.status = 'ACTIVE';
    this.props.updatedAt = new Date();
  }

  public updateDetails(details: Partial<Omit<CustomerProps, 'id' | 'customerCode'>>): void {
    Object.assign(this.props, details);
    this.validate();
    this.props.updatedAt = new Date();
  }
}
