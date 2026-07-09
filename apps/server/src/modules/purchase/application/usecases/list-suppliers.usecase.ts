import { Result } from '../../../../core/application/result.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';
import { SupplierResponseDTO } from '../dtos/supplier.dto.js';

export interface ListSuppliersInputDTO {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export class ListSuppliersUseCase {
  constructor(private readonly purchaseRepo: IPurchaseRepository) {}

  public async execute(
    input: ListSuppliersInputDTO
  ): Promise<Result<{ suppliers: SupplierResponseDTO[]; total: number }>> {
    const page = input.page || 1;
    const limit = input.limit || 10;
    const offset = (page - 1) * limit;

    const { suppliers, total } = await this.purchaseRepo.listSuppliers({
      search: input.search,
      status: input.status,
      limit,
      offset,
    });

    const items = suppliers.map((supplier) => ({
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
    }));

    return Result.ok({
      suppliers: items,
      total,
    });
  }
}
