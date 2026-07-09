import { Result } from '../../../../core/application/result.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';
import { PurchaseOrderResponseDTO } from '../dtos/purchase-order.dto.js';

export interface ListPurchaseOrdersInputDTO {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export class ListPurchaseOrdersUseCase {
  constructor(private readonly purchaseRepo: IPurchaseRepository) {}

  public async execute(
    input: ListPurchaseOrdersInputDTO
  ): Promise<Result<{ purchaseOrders: PurchaseOrderResponseDTO[]; total: number }>> {
    const page = input.page || 1;
    const limit = input.limit || 10;
    const offset = (page - 1) * limit;

    const { purchaseOrders, total } = await this.purchaseRepo.list({
      search: input.search,
      status: input.status,
      limit,
      offset,
    });

    const items = purchaseOrders.map((po) => {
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

      return {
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
      };
    });

    return Result.ok({
      purchaseOrders: items,
      total,
    });
  }
}
