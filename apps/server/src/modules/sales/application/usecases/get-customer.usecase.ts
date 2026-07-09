import { Result } from '../../../../core/application/result.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { CustomerResponseDTO } from '../dtos/customer.dto.js';

export class GetCustomerUseCase {
  constructor(private readonly repo: ISalesRepository) {}

  public async execute(id: string): Promise<Result<CustomerResponseDTO>> {
    const customer = await this.repo.findCustomerById(id);
    if (!customer) {
      return Result.notFound(new Error(`Customer with ID: ${id} not found.`));
    }

    return Result.ok<CustomerResponseDTO>({
      id: customer.getId(),
      customerCode: customer.getCustomerCode(),
      legalName: customer.getLegalName(),
      displayName: customer.getDisplayName(),
      email: customer.getEmail(),
      phone: customer.getPhone(),
      billingAddress: customer.getBillingAddress(),
      shippingAddresses: customer.getShippingAddresses(),
      taxNumber: customer.getTaxNumber(),
      creditLimit: customer.getCreditLimit(),
      paymentTerms: customer.getPaymentTerms(),
      status: customer.getStatus(),
      contacts: customer.getContacts(),
    });
  }
}
