import { PurchaseOrder } from '../entities/purchase-order.entity.js';
import { Supplier } from '../entities/supplier.entity.js';
import { GoodsReceipt } from '../entities/goods-receipt.entity.js';

export interface IPurchaseRepository {
  // Purchase Order
  findById(id: string): Promise<PurchaseOrder | null>;
  findByIdWithLock(id: string): Promise<PurchaseOrder | null>;
  findByPoNumber(poNumber: string): Promise<PurchaseOrder | null>;
  save(purchaseOrder: PurchaseOrder): Promise<void>;
  delete(id: string): Promise<void>;
  list(params: {
    search?: string;
    status?: string;
    limit: number;
    offset: number;
  }): Promise<{ purchaseOrders: PurchaseOrder[]; total: number }>;

  // Supplier
  findSupplierById(id: string): Promise<Supplier | null>;
  findBySupplierCode(code: string): Promise<Supplier | null>;
  saveSupplier(supplier: Supplier): Promise<void>;
  deleteSupplier(id: string): Promise<void>;
  listSuppliers(params: {
    search?: string;
    status?: string;
    limit: number;
    offset: number;
  }): Promise<{ suppliers: Supplier[]; total: number }>;

  // Goods Receipt
  saveReceipt(receipt: GoodsReceipt): Promise<void>;
  findReceiptById(id: string): Promise<GoodsReceipt | null>;
  findByReceiptNumber(receiptNumber: string): Promise<GoodsReceipt | null>;

  // History / Audit Trail
  saveHistoryEntry(entry: {
    purchaseOrderId: string;
    userId: string;
    fromStatus: string | null;
    toStatus: string;
    remarks?: string;
  }): Promise<void>;
  getHistory(
    purchaseOrderId: string
  ): Promise<
    {
      userId: string;
      fromStatus: string | null;
      toStatus: string;
      remarks?: string;
      actionTime: string;
    }[]
  >;
}
