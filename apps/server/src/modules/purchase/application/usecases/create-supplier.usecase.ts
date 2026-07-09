import { Result } from '../../../../core/application/result.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';
import { Supplier } from '../../domain/entities/supplier.entity.js';
import { CreateSupplierInputDTO, SupplierResponseDTO } from '../dtos/supplier.dto.js';
import { PurchaseDomainException } from '../../domain/exceptions/purchase-domain.exception.js';

export class CreateSupplierUseCase {
  constructor(
    private readonly purchaseRepo: IPurchaseRepository,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async execute(input: CreateSupplierInputDTO): Promise<Result<SupplierResponseDTO>> {
    try {
      const existing = await this.purchaseRepo.findBySupplierCode(input.supplierCode);
      if (existing) {
        return Result.conflict(
          new Error(`Supplier with code: ${input.supplierCode} already exists.`)
        );
      }

      const id = this.uuidGenerator.generate();
      const supplier = Supplier.create({
        id,
        supplierCode: input.supplierCode,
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
        status: input.status || 'ACTIVE',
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
