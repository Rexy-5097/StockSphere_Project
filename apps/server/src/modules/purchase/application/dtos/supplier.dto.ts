export interface SupplierContactDTO {
  name: string;
  email: string;
  phone?: string;
  role?: string;
}

export interface SupplierAddressDTO {
  type: string;
  street: string;
  city: string;
  state?: string;
  zip?: string;
  country: string;
}

export interface CreateSupplierInputDTO {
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
  status?: 'ACTIVE' | 'INACTIVE';
  contacts?: SupplierContactDTO[];
  addresses?: SupplierAddressDTO[];
}

export interface UpdateSupplierInputDTO {
  id: string;
  legalName?: string;
  displayName?: string;
  taxNumber?: string;
  email?: string;
  phone?: string;
  website?: string;
  currency?: string;
  paymentTerms?: string;
  leadTimeDays?: number;
  rating?: number;
  status?: 'ACTIVE' | 'INACTIVE';
  contacts?: SupplierContactDTO[];
  addresses?: SupplierAddressDTO[];
}

export interface SupplierResponseDTO {
  id: string;
  supplierCode: string;
  legalName: string;
  displayName?: string;
  taxNumber?: string;
  email?: string;
  phone?: string;
  website?: string;
  currency: string;
  paymentTerms?: string;
  leadTimeDays: number;
  rating: number;
  status: 'ACTIVE' | 'INACTIVE';
  contacts: SupplierContactDTO[];
  addresses: SupplierAddressDTO[];
  createdAt: string;
  updatedAt: string;
}
