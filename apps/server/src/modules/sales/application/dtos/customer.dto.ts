export interface CreateCustomerInputDTO {
  customerCode: string;
  legalName: string;
  displayName: string;
  email: string;
  phone?: string;
  billingAddress?: Record<string, unknown>;
  shippingAddresses: Record<string, unknown>[];
  taxNumber?: string;
  creditLimit: number;
  paymentTerms?: string;
  contacts: Record<string, unknown>[];
}

export interface CustomerResponseDTO {
  id: string;
  customerCode: string;
  legalName: string;
  displayName: string;
  email: string;
  phone?: string;
  billingAddress?: Record<string, unknown>;
  shippingAddresses: Record<string, unknown>[];
  taxNumber?: string;
  creditLimit: number;
  paymentTerms?: string;
  status: string;
  contacts: Record<string, unknown>[];
}
