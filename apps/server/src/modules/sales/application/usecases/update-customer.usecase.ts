import { Result } from '../../../../core/application/result.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { CustomerProps } from '../../domain/entities/customer.entity.js';
import { CustomerResponseDTO } from '../dtos/customer.dto.js';

export class UpdateCustomerUseCase {
  constructor(private readonly repo: ISalesRepository) {}

  public async execute(
    id: string,
    input: Partial<Omit<CustomerProps, 'id' | 'customerCode'>>
  ): Promise<Result<CustomerResponseDTO>> {
    const customer = await this.repo.findCustomerById(id);
    if (!customer) {
      return Result.notFound(new Error(`Customer with ID: ${id} not found.`));
    }

    try {
      customer.updateDetails(input);
      await this.repo.saveCustomer(customer);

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
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
