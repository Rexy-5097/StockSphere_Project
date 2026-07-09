import {
  Supplier,
  SupplierContact,
  SupplierAddress,
} from '../../domain/entities/supplier.entity.js';
import { PurchaseOrder } from '../../domain/entities/purchase-order.entity.js';
import { PurchaseOrderLine } from '../../domain/entities/purchase-order-line.entity.js';
import { GoodsReceipt } from '../../domain/entities/goods-receipt.entity.js';
import {
  GoodsReceiptLine,
  ReceivedConditionType,
} from '../../domain/entities/goods-receipt-line.entity.js';

interface SupplierRow {
  id: string;
  supplierCode: string;
  legalName: string;
  displayName?: string | null;
  taxNumber?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  currency: string;
  paymentTerms?: string | null;
  leadTimeDays: number;
  rating?: string | number | null;
  status: string;
  contacts?: unknown;
  addresses?: unknown;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

interface PurchaseOrderRow {
  id: string;
  supplierId: string;
  poNumber: string;
  status: string;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

interface PurchaseOrderLineRow {
  id: string;
  purchaseOrderId: string;
  productId: string;
  quantityOrdered: string | number;
  quantityReceived: string | number;
  unitCost: string | number;
  receivedCost?: string | number | null;
  taxRate?: string | number | null;
  discount?: string | number | null;
  uom: string;
  currency: string;
  supplierSku?: string | null;
  manufacturerSku?: string | null;
  expectedDelivery?: string | Date | null;
  remarks?: string | null;
}

interface GoodsReceiptRow {
  id: string;
  purchaseOrderId: string;
  warehouseId: string;
  userId: string;
  receiptNumber: string;
  receivedAt?: string | Date | null;
}

interface GoodsReceiptLineRow {
  id: string;
  goodsReceiptId: string;
  purchaseOrderLineId: string;
  quantityReceived: string | number;
  locationId: string;
  lotNumber?: string | null;
  serialNumber?: string | null;
  receivedCondition: string;
}

export class PurchaseMapper {
  public static toDomainSupplier(row: SupplierRow): Supplier {
    return Supplier.create({
      id: row.id,
      supplierCode: row.supplierCode,
      legalName: row.legalName,
      displayName: row.displayName ?? undefined,
      taxNumber: row.taxNumber ?? undefined,
      email: row.email ?? undefined,
      phone: row.phone ?? undefined,
      website: row.website ?? undefined,
      currency: row.currency,
      paymentTerms: row.paymentTerms ?? undefined,
      leadTimeDays: row.leadTimeDays,
      rating: row.rating ? Number(row.rating) : undefined,
      status: row.status as 'ACTIVE' | 'INACTIVE',
      contacts: (row.contacts as SupplierContact[]) || [],
      addresses: (row.addresses as SupplierAddress[]) || [],
      createdAt: row.createdAt ? new Date(row.createdAt) : undefined,
      updatedAt: row.updatedAt ? new Date(row.updatedAt) : undefined,
    });
  }

  public static toDomainPurchaseOrder(
    row: PurchaseOrderRow,
    lines: PurchaseOrderLine[] = []
  ): PurchaseOrder {
    const po = PurchaseOrder.create({
      id: row.id,
      supplierId: row.supplierId,
      poNumber: row.poNumber,
      status: row.status as
        | 'DRAFT'
        | 'SUBMITTED'
        | 'APPROVED'
        | 'PARTIALLY_RECEIVED'
        | 'COMPLETED'
        | 'CANCELLED'
        | 'REJECTED'
        | 'CLOSED'
        | 'EXPIRED',
      lines,
      createdAt: row.createdAt ? new Date(row.createdAt) : undefined,
      updatedAt: row.updatedAt ? new Date(row.updatedAt) : undefined,
    });
    return po;
  }

  public static toDomainPurchaseOrderLine(row: PurchaseOrderLineRow): PurchaseOrderLine {
    return PurchaseOrderLine.create({
      id: row.id,
      purchaseOrderId: row.purchaseOrderId,
      productId: row.productId,
      quantityOrdered: Number(row.quantityOrdered),
      quantityReceived: Number(row.quantityReceived),
      unitCost: Number(row.unitCost),
      receivedCost: row.receivedCost ? Number(row.receivedCost) : undefined,
      taxRate: row.taxRate ? Number(row.taxRate) : undefined,
      discount: row.discount ? Number(row.discount) : undefined,
      uom: row.uom,
      currency: row.currency,
      supplierSku: row.supplierSku ?? undefined,
      manufacturerSku: row.manufacturerSku ?? undefined,
      expectedDelivery: row.expectedDelivery ? new Date(row.expectedDelivery) : undefined,
      remarks: row.remarks ?? undefined,
    });
  }

  public static toDomainGoodsReceipt(
    row: GoodsReceiptRow,
    lines: GoodsReceiptLine[] = []
  ): GoodsReceipt {
    return GoodsReceipt.create({
      id: row.id,
      purchaseOrderId: row.purchaseOrderId,
      warehouseId: row.warehouseId,
      userId: row.userId,
      receiptNumber: row.receiptNumber,
      receivedAt: row.receivedAt ? new Date(row.receivedAt) : undefined,
      lines,
    });
  }

  public static toDomainGoodsReceiptLine(row: GoodsReceiptLineRow): GoodsReceiptLine {
    return GoodsReceiptLine.create({
      id: row.id,
      goodsReceiptId: row.goodsReceiptId,
      purchaseOrderLineId: row.purchaseOrderLineId,
      quantityReceived: Number(row.quantityReceived),
      locationId: row.locationId,
      lotNumber: row.lotNumber ?? undefined,
      serialNumber: row.serialNumber ?? undefined,
      receivedCondition: row.receivedCondition as ReceivedConditionType,
    });
  }
}
