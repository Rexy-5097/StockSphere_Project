import { SupplierCodeInvalidException } from '../exceptions/purchase-domain.exception.js';

export interface SupplierContact {
  name: string;
  email: string;
  phone?: string;
  role?: string;
}

export interface SupplierAddress {
  type: string; // BILLING, SHIPPING, WAREHOUSE
  street: string;
  city: string;
  state?: string;
  zip?: string;
  country: string;
}

export interface SupplierProps {
  id: string;
  supplierCode: string;
  legalName: string;
  displayName?: string;
  taxNumber?: string;
  email?: string;
  phone?: string;
  website?: string;
  currency?: string;
  paymentTerms?: string;
  leadTimeDays?: number;
  rating?: number;
  status: 'ACTIVE' | 'INACTIVE';
  contacts?: SupplierContact[];
  addresses?: SupplierAddress[];
  createdAt?: Date;
  updatedAt?: Date;
}

export class Supplier {
  private constructor(private readonly props: SupplierProps) {
    this.validate();
  }

  public static create(props: SupplierProps): Supplier {
    return new Supplier({
      ...props,
      currency: props.currency || 'USD',
      leadTimeDays: props.leadTimeDays ?? 7,
      rating: props.rating ?? 5.0,
      contacts: props.contacts || [],
      addresses: props.addresses || [],
      createdAt: props.createdAt || new Date(),
      updatedAt: props.updatedAt || new Date(),
    });
  }

  private validate(): void {
    if (!this.props.legalName || this.props.legalName.trim() === '') {
      throw new Error('Supplier legal name cannot be empty.');
    }
    const codeRegex = /^SUP-[A-Z0-9]{4,10}$/i;
    if (!this.props.supplierCode || !codeRegex.test(this.props.supplierCode)) {
      throw new SupplierCodeInvalidException();
    }
    if (this.props.email && !this.props.email.includes('@')) {
      throw new Error('Supplier email format is invalid.');
    }
    if (this.props.rating !== undefined && (this.props.rating < 0 || this.props.rating > 5)) {
      throw new Error('Supplier rating must be between 0 and 5.');
    }
  }

  public getId(): string {
    return this.props.id;
  }

  public getSupplierCode(): string {
    return this.props.supplierCode;
  }

  public getLegalName(): string {
    return this.props.legalName;
  }

  public getDisplayName(): string | undefined {
    return this.props.displayName;
  }

  public getTaxNumber(): string | undefined {
    return this.props.taxNumber;
  }

  public getEmail(): string | undefined {
    return this.props.email;
  }

  public getPhone(): string | undefined {
    return this.props.phone;
  }

  public getWebsite(): string | undefined {
    return this.props.website;
  }

  public getCurrency(): string {
    return this.props.currency!;
  }

  public getPaymentTerms(): string | undefined {
    return this.props.paymentTerms;
  }

  public getLeadTimeDays(): number {
    return this.props.leadTimeDays!;
  }

  public getRating(): number {
    return this.props.rating!;
  }

  public getStatus(): 'ACTIVE' | 'INACTIVE' {
    return this.props.status;
  }

  public getContacts(): SupplierContact[] {
    return this.props.contacts || [];
  }

  public getAddresses(): SupplierAddress[] {
    return this.props.addresses || [];
  }

  public getCreatedAt(): Date {
    return this.props.createdAt!;
  }

  public getUpdatedAt(): Date {
    return this.props.updatedAt!;
  }

  public isActive(): boolean {
    return this.props.status === 'ACTIVE';
  }

  public updateDetails(updates: Partial<Omit<SupplierProps, 'id' | 'supplierCode'>>): void {
    Object.assign(this.props, updates);
    this.props.updatedAt = new Date();
    this.validate();
  }

  public deactivate(): void {
    this.props.status = 'INACTIVE';
    this.props.updatedAt = new Date();
  }

  public activate(): void {
    this.props.status = 'ACTIVE';
    this.props.updatedAt = new Date();
  }
}
