import { Result } from '../../../../core/application/result.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';
import { Customer } from '../../domain/entities/customer.entity.js';
import { CreateCustomerInputDTO, CustomerResponseDTO } from '../dtos/customer.dto.js';

export class CreateCustomerUseCase {
  constructor(
    private readonly repo: ISalesRepository,
    private readonly uuidGenerator: IUUIDGenerator,
    private readonly eventPublisher: IEventPublisher
  ) {}

  public async execute(input: CreateCustomerInputDTO): Promise<Result<CustomerResponseDTO>> {
    try {
      const customer = Customer.create({
        id: this.uuidGenerator.generate(),
        customerCode: input.customerCode,
        legalName: input.legalName,
        displayName: input.displayName,
        email: input.email,
        phone: input.phone,
        billingAddress: input.billingAddress ?? {},
        shippingAddresses: input.shippingAddresses,
        taxNumber: input.taxNumber,
        creditLimit: input.creditLimit,
        paymentTerms: input.paymentTerms,
        status: 'ACTIVE',
        contacts: input.contacts,
      });

      await this.repo.saveCustomer(customer);

      // Emit event
      await this.eventPublisher.publish({
        eventName: 'CustomerCreated',
        occurredAt: customer.getCreatedAt(),
        payload: {
          customerId: customer.getId(),
          customerCode: customer.getCustomerCode(),
          legalName: customer.getLegalName(),
        },
      });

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
