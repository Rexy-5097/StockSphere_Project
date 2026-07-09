import { Result } from '../../../../core/application/result.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { CustomerResponseDTO } from '../dtos/customer.dto.js';

export class ListCustomersUseCase {
  constructor(private readonly repo: ISalesRepository) {}

  public async execute(params: {
    limit: number;
    offset: number;
  }): Promise<Result<{ customers: CustomerResponseDTO[]; total: number }>> {
    const result = await this.repo.listCustomers(params);
    const mapped = result.customers.map((c) => ({
      id: c.getId(),
      customerCode: c.getCustomerCode(),
      legalName: c.getLegalName(),
      displayName: c.getDisplayName(),
      email: c.getEmail(),
      phone: c.getPhone(),
      billingAddress: c.getBillingAddress(),
      shippingAddresses: c.getShippingAddresses(),
      taxNumber: c.getTaxNumber(),
      creditLimit: c.getCreditLimit(),
      paymentTerms: c.getPaymentTerms(),
      status: c.getStatus(),
      contacts: c.getContacts(),
    }));

    return Result.ok({
      customers: mapped,
      total: result.total,
    });
  }
}
