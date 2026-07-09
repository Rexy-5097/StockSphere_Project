import { Result } from '../../../../core/application/result.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';
import { IProductRepository } from '../../../product/domain/repositories/product.repository.interface.js';
import { PurchaseOrder } from '../../domain/entities/purchase-order.entity.js';
import { PurchaseOrderLine } from '../../domain/entities/purchase-order-line.entity.js';
import {
  InactiveSupplierException,
  PurchaseDomainException,
} from '../../domain/exceptions/purchase-domain.exception.js';
import {
  CreatePurchaseOrderInputDTO,
  PurchaseOrderResponseDTO,
} from '../dtos/purchase-order.dto.js';

export class CreatePurchaseOrderUseCase {
  constructor(
    private readonly purchaseRepo: IPurchaseRepository,
    private readonly productRepo: IProductRepository,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async execute(
    input: CreatePurchaseOrderInputDTO
  ): Promise<Result<PurchaseOrderResponseDTO>> {
    try {
      // 1. Verify Supplier exists & is ACTIVE
      const supplier = await this.purchaseRepo.findSupplierById(input.supplierId);
      if (!supplier) {
        return Result.notFound(new Error(`Supplier with ID: ${input.supplierId} not found.`));
      }
      if (!supplier.isActive()) {
        throw new InactiveSupplierException(
          `Cannot create purchase order for inactive supplier: ${supplier.getLegalName()}`
        );
      }

      // 2. Verify duplicate PO number
      const existingPo = await this.purchaseRepo.findByPoNumber(input.poNumber);
      if (existingPo) {
        return Result.conflict(
          new Error(`Purchase Order with PO number: ${input.poNumber} already exists.`)
        );
      }

      // 3. Process line items & verify products
      const lines: PurchaseOrderLine[] = [];
      const productIds = new Set<string>();

      const poId = this.uuidGenerator.generate();

      for (const line of input.lines) {
        if (productIds.has(line.productId)) {
          throw new Error(`Duplicate product ${line.productId} in same purchase order.`);
        }
        productIds.add(line.productId);

        const product = await this.productRepo.findById(line.productId);
        if (!product) {
          return Result.notFound(new Error(`Product with ID: ${line.productId} not found.`));
        }

        const expDelivery = line.expectedDelivery ? new Date(line.expectedDelivery) : undefined;
        if (expDelivery && expDelivery < new Date()) {
          throw new Error('Expected delivery date cannot be in the past.');
        }

        const lineId = this.uuidGenerator.generate();
        lines.push(
          PurchaseOrderLine.create({
            id: lineId,
            purchaseOrderId: poId,
            productId: line.productId,
            quantityOrdered: line.quantityOrdered,
            quantityReceived: 0,
            unitCost: line.unitCost,
            taxRate: line.taxRate,
            discount: line.discount,
            uom: line.uom,
            currency: line.currency || supplier.getCurrency(),
            supplierSku: line.supplierSku,
            manufacturerSku: line.manufacturerSku,
            expectedDelivery: expDelivery,
            remarks: line.remarks,
          })
        );
      }

      const po = PurchaseOrder.create({
        id: poId,
        supplierId: input.supplierId,
        poNumber: input.poNumber,
        status: 'DRAFT',
        lines,
      });

      po.addHistoryEntry(null, 'DRAFT', 'Purchase order created in draft state.');
      await this.purchaseRepo.save(po);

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
    } catch (error) {
      if (error instanceof PurchaseDomainException) {
        return Result.validation(error);
      }
      throw error;
    }
  }
}
