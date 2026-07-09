import { randomUUID } from 'crypto';
import { Result } from '../../../../core/application/result.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IInventoryRepository } from '../../domain/repositories/inventory.repository.interface.js';
import { IWarehouseRepository } from '../../../warehouse/domain/repositories/warehouse.repository.interface.js';
import { IProductRepository } from '../../../product/domain/repositories/product.repository.interface.js';
import { StockItem } from '../../domain/entities/stock-item.entity.js';
import { InventoryLedgerEntry } from '../../domain/entities/inventory-ledger-entry.entity.js';
import { InventoryDomainException } from '../../domain/exceptions/inventory-domain.exception.js';
import { StockInputDTO, StockItemResponseDTO } from '../dtos/inventory.dto.js';

export class StockInUseCase {
  constructor(
    private readonly inventoryRepo: IInventoryRepository,
    private readonly warehouseRepo: IWarehouseRepository,
    private readonly productRepo: IProductRepository,
    private readonly txManager: ITransactionManager
  ) {}

  public async execute(input: StockInputDTO): Promise<Result<StockItemResponseDTO>> {
    try {
      return await this.txManager.execute(async () => {
        // 1. Verify cross-context dependencies
        const product = await this.productRepo.findById(input.productId);
        if (!product) {
          return Result.notFound(new Error(`Product ID: ${input.productId} not found.`));
        }

        const location = await this.warehouseRepo.findLocationById(input.locationId);
        if (!location) {
          return Result.notFound(new Error(`Location ID: ${input.locationId} not found.`));
        }

        // 2. Lock and retrieve existing StockItem or instantiate a new one
        let stockItem = await this.inventoryRepo.findByProductAndLocationWithLock(
          input.productId,
          input.locationId
        );

        if (!stockItem) {
          stockItem = StockItem.create({
            id: randomUUID(),
            productId: input.productId,
            locationId: input.locationId,
            quantity: 0,
            lotNumber: input.lotNumber,
            serialNumber: input.serialNumber,
          });
        }

        // 3. Atomically add quantity
        stockItem.add(input.quantity);
        await this.inventoryRepo.save(stockItem);

        // 4. Record ledger audit entry
        const ledgerEntry = InventoryLedgerEntry.create({
          id: randomUUID(),
          transactionTime: new Date(),
          productId: input.productId,
          destinationLocationId: input.locationId,
          quantity: input.quantity,
          adjustmentReason: 'RECEIPT',
          userId: input.userId,
        });
        await this.inventoryRepo.saveLedgerEntry(ledgerEntry);

        return Result.ok<StockItemResponseDTO>({
          id: stockItem.getId(),
          productId: stockItem.getProductId(),
          locationId: stockItem.getLocationId(),
          quantity: stockItem.getQuantity(),
          lotNumber: stockItem.getLotNumber(),
          serialNumber: stockItem.getSerialNumber(),
          receivedDate: stockItem.getReceivedDate().toISOString(),
        });
      });
    } catch (error) {
      if (error instanceof InventoryDomainException) {
        return Result.validation(error);
      }
      throw error;
    }
  }
}
