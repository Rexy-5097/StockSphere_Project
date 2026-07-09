import { Result } from '../../../../core/application/result.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';
import { PurchaseOrderResponseDTO } from '../dtos/purchase-order.dto.js';

export class GetPurchaseOrderUseCase {
  constructor(private readonly purchaseRepo: IPurchaseRepository) {}

  public async execute(id: string): Promise<Result<PurchaseOrderResponseDTO>> {
    const po = await this.purchaseRepo.findById(id);
    if (!po) {
      return Result.notFound(new Error(`Purchase Order with ID: ${id} not found.`));
    }

    const mappedLines = po.getLines().map((l) => ({
      id: l.getId(),
      productId: l.getProductId(),
      quantityOrdered: l.getQuantityOrdered(),
      quantityReceived: l.getQuantityReceived(),
      unitCost: l.getUnitCost(),
      receivedCost: l.getReceivedCost(),
      taxRate: l.getTaxRate(),
      discount: l.getDiscount(),
      uom: l.getUom(),
      currency: l.getCurrency(),
      supplierSku: l.getSupplierSku(),
      manufacturerSku: l.getManufacturerSku(),
      expectedDelivery: l.getExpectedDelivery()?.toISOString(),
      remarks: l.getRemarks(),
      subtotal: l.getSubtotal(),
      taxAmount: l.getTaxAmount(),
      total: l.getTotal(),
    }));

    return Result.ok<PurchaseOrderResponseDTO>({
      id: po.getId(),
      supplierId: po.getSupplierId(),
      poNumber: po.getPoNumber(),
      status: po.getStatus(),
      lines: mappedLines,
      subtotal: po.getSubtotal(),
      taxAmount: po.getTaxAmount(),
      grandTotal: po.getGrandTotal(),
      createdAt: po.getCreatedAt().toISOString(),
      updatedAt: po.getUpdatedAt().toISOString(),
    });
  }
}
