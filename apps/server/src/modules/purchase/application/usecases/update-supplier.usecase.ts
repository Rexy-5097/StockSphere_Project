import { Result } from '../../../../core/application/result.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';
import { UpdateSupplierInputDTO, SupplierResponseDTO } from '../dtos/supplier.dto.js';
import { PurchaseDomainException } from '../../domain/exceptions/purchase-domain.exception.js';

export class UpdateSupplierUseCase {
  constructor(private readonly purchaseRepo: IPurchaseRepository) {}

  public async execute(input: UpdateSupplierInputDTO): Promise<Result<SupplierResponseDTO>> {
    try {
      const supplier = await this.purchaseRepo.findSupplierById(input.id);
      if (!supplier) {
        return Result.notFound(new Error(`Supplier with ID: ${input.id} not found.`));
      }

      supplier.updateDetails({
        legalName: input.legalName,
        displayName: input.displayName,
        taxNumber: input.taxNumber,
        email: input.email,
        phone: input.phone,
        website: input.website,
        currency: input.currency,
        paymentTerms: input.paymentTerms,
        leadTimeDays: input.leadTimeDays,
        rating: input.rating,
        status: input.status,
        contacts: input.contacts,
        addresses: input.addresses,
      });

      await this.purchaseRepo.saveSupplier(supplier);

      return Result.ok<SupplierResponseDTO>({
        id: supplier.getId(),
        supplierCode: supplier.getSupplierCode(),
        legalName: supplier.getLegalName(),
        displayName: supplier.getDisplayName(),
        taxNumber: supplier.getTaxNumber(),
        email: supplier.getEmail(),
        phone: supplier.getPhone(),
        website: supplier.getWebsite(),
        currency: supplier.getCurrency(),
        paymentTerms: supplier.getPaymentTerms(),
        leadTimeDays: supplier.getLeadTimeDays(),
        rating: supplier.getRating(),
        status: supplier.getStatus(),
        contacts: supplier.getContacts(),
        addresses: supplier.getAddresses(),
        createdAt: supplier.getCreatedAt().toISOString(),
        updatedAt: supplier.getUpdatedAt().toISOString(),
      });
    } catch (error) {
      if (error instanceof PurchaseDomainException) {
        return Result.validation(error);
      }
      throw error;
    }
  }
}
