import { eq, and, or, ilike, count, sql, SQL } from 'drizzle-orm';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';
import { PurchaseOrder } from '../../domain/entities/purchase-order.entity.js';
import { Supplier } from '../../domain/entities/supplier.entity.js';
import { GoodsReceipt } from '../../domain/entities/goods-receipt.entity.js';
import { db } from '../../../../core/database/db.js';
import { getClient } from '../../../../core/database/transaction-context.js';
import {
  suppliers,
  purchaseOrders,
  purchaseOrderLines,
  goodsReceipts,
  goodsReceiptLines,
  purchaseOrderHistory,
} from './purchase.schema.js';
import { PurchaseMapper } from './purchase.mapper.js';
import { MeasurePerformance } from '../../../../core/http/metrics.js';
import { mapDatabaseException } from '../../../../core/database/database-exception.mapper.js';

export class PurchaseRepositoryAdapter implements IPurchaseRepository {
  @MeasurePerformance()
  public async findById(id: string): Promise<PurchaseOrder | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(purchaseOrders)
        .where(and(eq(purchaseOrders.id, id), sql`${purchaseOrders.deletedAt} IS NULL`));
      if (!row) return null;

      const linesRows = await client
        .select()
        .from(purchaseOrderLines)
        .where(eq(purchaseOrderLines.purchaseOrderId, id));
      const lines = linesRows.map((r) => PurchaseMapper.toDomainPurchaseOrderLine(r));

      return PurchaseMapper.toDomainPurchaseOrder(row, lines);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findByIdWithLock(id: string): Promise<PurchaseOrder | null> {
    try {
      const client = getClient(db);
      // SELECT FOR UPDATE on purchase order
      const [row] = await client
        .select()
        .from(purchaseOrders)
        .where(and(eq(purchaseOrders.id, id), sql`${purchaseOrders.deletedAt} IS NULL`))
        .for('update');
      if (!row) return null;

      // SELECT FOR UPDATE on purchase order lines
      const linesRows = await client
        .select()
        .from(purchaseOrderLines)
        .where(eq(purchaseOrderLines.purchaseOrderId, id))
        .for('update');
      const lines = linesRows.map((r) => PurchaseMapper.toDomainPurchaseOrderLine(r));

      return PurchaseMapper.toDomainPurchaseOrder(row, lines);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findByPoNumber(poNumber: string): Promise<PurchaseOrder | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(purchaseOrders)
        .where(
          and(eq(purchaseOrders.poNumber, poNumber), sql`${purchaseOrders.deletedAt} IS NULL`)
        );
      if (!row) return null;

      const linesRows = await client
        .select()
        .from(purchaseOrderLines)
        .where(eq(purchaseOrderLines.purchaseOrderId, row.id));
      const lines = linesRows.map((r) => PurchaseMapper.toDomainPurchaseOrderLine(r));

      return PurchaseMapper.toDomainPurchaseOrder(row, lines);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async save(purchaseOrder: PurchaseOrder): Promise<void> {
    try {
      const client = getClient(db);

      // Upsert Purchase Order
      await client
        .insert(purchaseOrders)
        .values({
          id: purchaseOrder.getId(),
          supplierId: purchaseOrder.getSupplierId(),
          poNumber: purchaseOrder.getPoNumber(),
          status: purchaseOrder.getStatus(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: purchaseOrders.id,
          set: {
            supplierId: purchaseOrder.getSupplierId(),
            poNumber: purchaseOrder.getPoNumber(),
            status: purchaseOrder.getStatus(),
            updatedAt: new Date(),
          },
        });

      // Synchronize Lines
      const currentLines = purchaseOrder.getLines();

      // Delete lines that were removed
      if (currentLines.length > 0) {
        const keptIds = currentLines.map((l) => l.getId());
        await client
          .delete(purchaseOrderLines)
          .where(
            and(
              eq(purchaseOrderLines.purchaseOrderId, purchaseOrder.getId()),
              sql`id NOT IN (${sql.join(keptIds, sql`, `)})`
            )
          );
      } else {
        await client
          .delete(purchaseOrderLines)
          .where(eq(purchaseOrderLines.purchaseOrderId, purchaseOrder.getId()));
      }

      // Upsert lines
      for (const line of currentLines) {
        await client
          .insert(purchaseOrderLines)
          .values({
            id: line.getId(),
            purchaseOrderId: purchaseOrder.getId(),
            productId: line.getProductId(),
            quantityOrdered: String(line.getQuantityOrdered()),
            quantityReceived: String(line.getQuantityReceived()),
            unitCost: String(line.getUnitCost()),
            unitPrice: String(line.getUnitCost()), // unitPrice maps unitCost
            receivedCost: String(line.getReceivedCost()),
            taxRate: String(line.getTaxRate()),
            discount: String(line.getDiscount()),
            uom: line.getUom(),
            currency: line.getCurrency(),
            supplierSku: line.getSupplierSku() ?? null,
            manufacturerSku: line.getManufacturerSku() ?? null,
            expectedDelivery: line.getExpectedDelivery() ?? null,
            remarks: line.getRemarks() ?? null,
          })
          .onConflictDoUpdate({
            target: purchaseOrderLines.id,
            set: {
              quantityOrdered: String(line.getQuantityOrdered()),
              quantityReceived: String(line.getQuantityReceived()),
              unitCost: String(line.getUnitCost()),
              unitPrice: String(line.getUnitCost()),
              receivedCost: String(line.getReceivedCost()),
              taxRate: String(line.getTaxRate()),
              discount: String(line.getDiscount()),
              uom: line.getUom(),
              currency: line.getCurrency(),
              supplierSku: line.getSupplierSku() ?? null,
              manufacturerSku: line.getManufacturerSku() ?? null,
              expectedDelivery: line.getExpectedDelivery() ?? null,
              remarks: line.getRemarks() ?? null,
            },
          });
      }

      // Save History Entries
      const newHistory = purchaseOrder.getStatusHistory();
      for (const entry of newHistory) {
        await this.saveHistoryEntry({
          purchaseOrderId: purchaseOrder.getId(),
          userId: '00000000-0000-0000-0000-000000000000', // Default SYSTEM UUID for tracking
          fromStatus: entry.fromStatus,
          toStatus: entry.toStatus,
          remarks: entry.remarks,
        });
      }
      purchaseOrder.getStatusHistory().length = 0; // Clear history cache
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async delete(id: string): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .update(purchaseOrders)
        .set({ deletedAt: new Date() })
        .where(eq(purchaseOrders.id, id));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async list(params: {
    search?: string;
    status?: string;
    limit: number;
    offset: number;
  }): Promise<{ purchaseOrders: PurchaseOrder[]; total: number }> {
    try {
      const client = getClient(db);
      const conditions: (SQL | undefined)[] = [sql`${purchaseOrders.deletedAt} IS NULL`];

      if (params.status) {
        conditions.push(eq(purchaseOrders.status, params.status));
      }
      if (params.search) {
        conditions.push(ilike(purchaseOrders.poNumber, `%${params.search}%`));
      }

      const whereClause = and(...conditions);

      const rows = await client
        .select()
        .from(purchaseOrders)
        .where(whereClause)
        .limit(params.limit)
        .offset(params.offset);

      const [totalCountRow] = await client
        .select({ value: count() })
        .from(purchaseOrders)
        .where(whereClause);

      const pos: PurchaseOrder[] = [];
      for (const row of rows) {
        const linesRows = await client
          .select()
          .from(purchaseOrderLines)
          .where(eq(purchaseOrderLines.purchaseOrderId, row.id));
        const lines = linesRows.map((r) => PurchaseMapper.toDomainPurchaseOrderLine(r));
        pos.push(PurchaseMapper.toDomainPurchaseOrder(row, lines));
      }

      return {
        purchaseOrders: pos,
        total: totalCountRow?.value || 0,
      };
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findSupplierById(id: string): Promise<Supplier | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(suppliers)
        .where(and(eq(suppliers.id, id), sql`${suppliers.deletedAt} IS NULL`));
      if (!row) return null;
      return PurchaseMapper.toDomainSupplier(row);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findBySupplierCode(code: string): Promise<Supplier | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(suppliers)
        .where(and(eq(suppliers.supplierCode, code), sql`${suppliers.deletedAt} IS NULL`));
      if (!row) return null;
      return PurchaseMapper.toDomainSupplier(row);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async saveSupplier(supplier: Supplier): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(suppliers)
        .values({
          id: supplier.getId(),
          supplierCode: supplier.getSupplierCode(),
          legalName: supplier.getLegalName(),
          displayName: supplier.getDisplayName() ?? null,
          taxNumber: supplier.getTaxNumber() ?? null,
          email: supplier.getEmail() ?? null,
          phone: supplier.getPhone() ?? null,
          website: supplier.getWebsite() ?? null,
          currency: supplier.getCurrency(),
          paymentTerms: supplier.getPaymentTerms() ?? null,
          leadTimeDays: supplier.getLeadTimeDays(),
          rating: String(supplier.getRating()),
          status: supplier.getStatus(),
          contacts: supplier.getContacts(),
          addresses: supplier.getAddresses(),
          contactInfo: supplier.getEmail() ?? null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: suppliers.id,
          set: {
            legalName: supplier.getLegalName(),
            displayName: supplier.getDisplayName() ?? null,
            taxNumber: supplier.getTaxNumber() ?? null,
            email: supplier.getEmail() ?? null,
            phone: supplier.getPhone() ?? null,
            website: supplier.getWebsite() ?? null,
            currency: supplier.getCurrency(),
            paymentTerms: supplier.getPaymentTerms() ?? null,
            leadTimeDays: supplier.getLeadTimeDays(),
            rating: String(supplier.getRating()),
            status: supplier.getStatus(),
            contacts: supplier.getContacts(),
            addresses: supplier.getAddresses(),
            contactInfo: supplier.getEmail() ?? null,
            updatedAt: new Date(),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async deleteSupplier(id: string): Promise<void> {
    try {
      const client = getClient(db);
      await client.update(suppliers).set({ deletedAt: new Date() }).where(eq(suppliers.id, id));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async listSuppliers(params: {
    search?: string;
    status?: string;
    limit: number;
    offset: number;
  }): Promise<{ suppliers: Supplier[]; total: number }> {
    try {
      const client = getClient(db);
      const conditions: (SQL | undefined)[] = [sql`${suppliers.deletedAt} IS NULL`];

      if (params.status) {
        conditions.push(eq(suppliers.status, params.status));
      }
      if (params.search) {
        conditions.push(
          or(
            ilike(suppliers.legalName, `%${params.search}%`),
            ilike(suppliers.supplierCode, `%${params.search}%`)
          )
        );
      }

      const whereClause = and(...conditions);

      const rows = await client
        .select()
        .from(suppliers)
        .where(whereClause)
        .limit(params.limit)
        .offset(params.offset);

      const [totalCountRow] = await client
        .select({ value: count() })
        .from(suppliers)
        .where(whereClause);

      return {
        suppliers: rows.map((r) => PurchaseMapper.toDomainSupplier(r)),
        total: totalCountRow?.value || 0,
      };
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async saveReceipt(receipt: GoodsReceipt): Promise<void> {
    try {
      const client = getClient(db);
      await client.insert(goodsReceipts).values({
        id: receipt.getId(),
        purchaseOrderId: receipt.getPurchaseOrderId(),
        warehouseId: receipt.getWarehouseId(),
        userId: receipt.getUserId(),
        receiptNumber: receipt.getReceiptNumber(),
        receivedAt: receipt.getReceivedAt(),
      });

      for (const line of receipt.getLines()) {
        await client.insert(goodsReceiptLines).values({
          id: line.getId(),
          goodsReceiptId: receipt.getId(),
          purchaseOrderLineId: line.getPurchaseOrderLineId(),
          quantityReceived: String(line.getQuantityReceived()),
          locationId: line.getLocationId(),
          lotNumber: line.getLotNumber() ?? null,
          serialNumber: line.getSerialNumber() ?? null,
          receivedCondition: line.getReceivedCondition(),
        });
      }
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findReceiptById(id: string): Promise<GoodsReceipt | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(goodsReceipts).where(eq(goodsReceipts.id, id));
      if (!row) return null;

      const lineRows = await client
        .select()
        .from(goodsReceiptLines)
        .where(eq(goodsReceiptLines.goodsReceiptId, id));
      const lines = lineRows.map((r) => PurchaseMapper.toDomainGoodsReceiptLine(r));

      return PurchaseMapper.toDomainGoodsReceipt(row, lines);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findByReceiptNumber(receiptNumber: string): Promise<GoodsReceipt | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(goodsReceipts)
        .where(eq(goodsReceipts.receiptNumber, receiptNumber));
      if (!row) return null;

      const lineRows = await client
        .select()
        .from(goodsReceiptLines)
        .where(eq(goodsReceiptLines.goodsReceiptId, row.id));
      const lines = lineRows.map((r) => PurchaseMapper.toDomainGoodsReceiptLine(r));

      return PurchaseMapper.toDomainGoodsReceipt(row, lines);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async saveHistoryEntry(entry: {
    purchaseOrderId: string;
    userId: string;
    fromStatus: string | null;
    toStatus: string;
    remarks?: string;
  }): Promise<void> {
    try {
      const client = getClient(db);
      await client.insert(purchaseOrderHistory).values({
        id: crypto.randomUUID ? crypto.randomUUID() : (sql`gen_random_uuid()` as unknown as string),
        purchaseOrderId: entry.purchaseOrderId,
        userId: entry.userId,
        fromStatus: entry.fromStatus,
        toStatus: entry.toStatus,
        remarks: entry.remarks ?? null,
      });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async getHistory(purchaseOrderId: string): Promise<
    {
      userId: string;
      fromStatus: string | null;
      toStatus: string;
      remarks?: string;
      actionTime: string;
    }[]
  > {
    try {
      const client = getClient(db);
      const rows = await client
        .select()
        .from(purchaseOrderHistory)
        .where(eq(purchaseOrderHistory.purchaseOrderId, purchaseOrderId));

      return rows.map((r) => ({
        userId: r.userId,
        fromStatus: r.fromStatus,
        toStatus: r.toStatus,
        remarks: r.remarks ?? undefined,
        actionTime: r.actionTime.toISOString(),
      }));
    } catch (error) {
      mapDatabaseException(error);
    }
  }
}
