import { Result } from '../../../../core/application/result.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { IPurchaseRepository } from '../../domain/repositories/purchase.repository.interface.js';
import { IInventoryRepository } from '../../../inventory/domain/repositories/inventory.repository.interface.js';
import { IWarehouseRepository } from '../../../warehouse/domain/repositories/warehouse.repository.interface.js';
import { GoodsReceiptMatchingDomainService } from '../../domain/services/goods-receipt-matching.domain-service.js';
import { GoodsReceipt } from '../../domain/entities/goods-receipt.entity.js';
import { GoodsReceiptLine } from '../../domain/entities/goods-receipt-line.entity.js';
import { StockItem } from '../../../inventory/domain/entities/stock-item.entity.js';
import { InventoryLedgerEntry } from '../../../inventory/domain/entities/inventory-ledger-entry.entity.js';
import { ReceiveGoodsInputDTO, ReceiveGoodsOutputDTO } from '../dtos/receive-goods.dto.js';
import {
  DuplicateReceiptException,
  PurchaseDomainException,
} from '../../domain/exceptions/purchase-domain.exception.js';

export class ReceiveGoodsUseCase {
  constructor(
    private readonly purchaseRepo: IPurchaseRepository,
    private readonly inventoryRepo: IInventoryRepository,
    private readonly warehouseRepo: IWarehouseRepository,
    private readonly receiptMatchingService: GoodsReceiptMatchingDomainService,
    private readonly txManager: ITransactionManager,
    private readonly eventPublisher: IEventPublisher,
    private readonly uuidGenerator: IUUIDGenerator,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(input: ReceiveGoodsInputDTO): Promise<Result<ReceiveGoodsOutputDTO>> {
    if (input.lines.length === 0) {
      return Result.validation(new Error('Cannot process receipt check-in with empty lines.'));
    }

    try {
      return await this.txManager.execute(async () => {
        // 1. Pessimistic Lock and Resolve target Purchase Order
        const po = await this.purchaseRepo.findByIdWithLock(input.purchaseOrderId);
        if (!po) {
          return Result.notFound(
            new Error(`Purchase Order with ID: ${input.purchaseOrderId} not found.`)
          );
        }

        // 2. Validate Idempotency (Receipt number uniqueness check)
        const existingReceipt = await this.purchaseRepo.findByReceiptNumber(input.receiptNumber);
        if (existingReceipt) {
          throw new DuplicateReceiptException(
            `Receipt with number: ${input.receiptNumber} already exists.`
          );
        }

        // 3. Verify Warehouse active & exists
        const warehouse = await this.warehouseRepo.findById(input.warehouseId);
        if (!warehouse) {
          return Result.notFound(new Error(`Warehouse with ID: ${input.warehouseId} not found.`));
        }

        // 4. Build GoodsReceipt instance
        const receiptId = this.uuidGenerator.generate();
        const receiptLines: GoodsReceiptLine[] = [];

        for (const line of input.lines) {
          // Verify target location under warehouse exists
          const location = await this.warehouseRepo.findLocationById(line.locationId);
          if (!location) {
            return Result.notFound(new Error(`Location with ID: ${line.locationId} not found.`));
          }

          receiptLines.push(
            GoodsReceiptLine.create({
              id: this.uuidGenerator.generate(),
              goodsReceiptId: receiptId,
              purchaseOrderLineId: line.purchaseOrderLineId,
              quantityReceived: line.quantityReceived,
              locationId: line.locationId,
              lotNumber: line.lotNumber,
              serialNumber: line.serialNumber,
              receivedCondition: line.receivedCondition || 'GOOD',
            })
          );
        }

        const receipt = GoodsReceipt.create({
          id: receiptId,
          purchaseOrderId: input.purchaseOrderId,
          warehouseId: input.warehouseId,
          userId: this.currentUser.getId(),
          receiptNumber: input.receiptNumber,
          lines: receiptLines,
        });

        // 5. Process receiving and match lines against PO guidelines (updates po status and lines received counts)
        this.receiptMatchingService.processReceipt(po, receipt);

        // 6. Perform inventory stock additions and ledger entries
        let totalValueReceived = 0;
        for (const receiptLine of receiptLines) {
          const poLine = po.getLine(receiptLine.getPurchaseOrderLineId())!;
          const productId = poLine.getProductId();
          const quantityReceived = receiptLine.getQuantityReceived();
          const unitCost = poLine.getUnitCost();

          totalValueReceived += quantityReceived * unitCost;

          // Lock corresponding StockItem (SELECT FOR UPDATE)
          let stockItem = await this.inventoryRepo.findByProductAndLocationWithLock(
            productId,
            receiptLine.getLocationId()
          );

          if (!stockItem) {
            stockItem = StockItem.create({
              id: this.uuidGenerator.generate(),
              productId,
              locationId: receiptLine.getLocationId(),
              quantity: 0,
              lotNumber: receiptLine.getLotNumber(),
              serialNumber: receiptLine.getSerialNumber(),
            });
          }

          stockItem.add(quantityReceived);
          await this.inventoryRepo.save(stockItem);

          // Create ledger entry
          const ledgerEntry = InventoryLedgerEntry.create({
            id: this.uuidGenerator.generate(),
            transactionTime: new Date(),
            productId,
            destinationLocationId: receiptLine.getLocationId(),
            quantity: quantityReceived,
            adjustmentReason: 'RECEIPT',
            userId: this.currentUser.getId(),
          });
          await this.inventoryRepo.saveLedgerEntry(ledgerEntry);
        }

        // 7. Persist updates
        await this.purchaseRepo.save(po);
        await this.purchaseRepo.saveReceipt(receipt);

        // 8. Publish domain events
        await this.eventPublisher.publish({
          eventName: 'GoodsReceived',
          occurredAt: receipt.getReceivedAt(),
          payload: {
            goodsReceiptId: receipt.getId(),
            purchaseOrderId: po.getId(),
            receiptNumber: receipt.getReceiptNumber(),
            operatorId: receipt.getUserId(),
            poStatus: po.getStatus(),
          },
        });

        await this.eventPublisher.publish({
          eventName: 'InventoryUpdated',
          occurredAt: receipt.getReceivedAt(),
          payload: {
            reason: 'RECEIPT',
            receiptNumber: receipt.getReceiptNumber(),
          },
        });

        await this.eventPublisher.publish({
          eventName: 'PurchaseOrderUpdated',
          occurredAt: receipt.getReceivedAt(),
          payload: {
            purchaseOrderId: po.getId(),
            status: po.getStatus(),
          },
        });

        await this.eventPublisher.publish({
          eventName: 'StockValueChanged',
          occurredAt: receipt.getReceivedAt(),
          payload: {
            purchaseOrderId: po.getId(),
            changeAmount: totalValueReceived,
            direction: 'INCREASE',
          },
        });

        return Result.ok<ReceiveGoodsOutputDTO>({
          goodsReceiptId: receipt.getId(),
          purchaseOrderId: po.getId(),
          receiptNumber: receipt.getReceiptNumber(),
          poStatus: po.getStatus(),
          receivedAt: receipt.getReceivedAt().toISOString(),
        });
      });
    } catch (error) {
      if (error instanceof PurchaseDomainException) {
        return Result.validation(error);
      }
      throw error;
    }
  }
}
