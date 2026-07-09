import { Result } from '../../../../core/application/result.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';
import { SupplierResponseDTO } from '../dtos/supplier.dto.js';

export class GetSupplierUseCase {
  constructor(private readonly purchaseRepo: IPurchaseRepository) {}

  public async execute(id: string): Promise<Result<SupplierResponseDTO>> {
    const supplier = await this.purchaseRepo.findSupplierById(id);
    if (!supplier) {
      return Result.notFound(new Error(`Supplier with ID: ${id} not found.`));
    }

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
  }
}
