import { Result } from '../../../../core/application/result.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IEventPublisher } from '../../../../core/application/event-publisher.interface.js';
import { ICurrentUser } from '../../../../core/application/current-user.interface.js';
import { IInventoryRepository } from '../../domain/repositories/inventory.repository.interface.js';
import { IWarehouseRepository } from '../../../warehouse/domain/repositories/warehouse.repository.interface.js';
import { IProductRepository } from '../../../product/domain/repositories/product.repository.interface.js';
import { StockMovementDomainService } from '../../domain/services/stock-movement.domain-service.js';
import { StockItem } from '../../domain/entities/stock-item.entity.js';
import { WarehouseDomainException } from '../../../warehouse/domain/exceptions/warehouse-domain.exception.js';
import { InventoryDomainException } from '../../domain/exceptions/inventory-domain.exception.js';
import {
  TransferInventoryInputDTO,
  TransferInventoryOutputDTO,
} from '../dtos/transfer-inventory.dto.js';

export class TransferInventoryUseCase {
  constructor(
    private readonly inventoryRepo: IInventoryRepository,
    private readonly warehouseRepo: IWarehouseRepository,
    private readonly productRepo: IProductRepository,
    private readonly stockMovementService: StockMovementDomainService,
    private readonly txManager: ITransactionManager,
    private readonly eventPublisher: IEventPublisher,
    private readonly uuidGenerator: IUUIDGenerator,
    private readonly currentUser: ICurrentUser
  ) {}

  public async execute(
    input: TransferInventoryInputDTO
  ): Promise<Result<TransferInventoryOutputDTO>> {
    try {
      // Execute the entire relocation flow within a database transaction boundary
      return await this.txManager.execute(async () => {
        // 1. Resolve product & layout locations (cross-context dependencies)
        const product = await this.productRepo.findById(input.productId);
        if (!product) {
          return Result.notFound(new Error(`Product ID: ${input.productId} not found in catalog.`));
        }

        const sourceLoc = await this.warehouseRepo.findLocationById(input.sourceLocationId);
        if (!sourceLoc) {
          return Result.notFound(
            new Error(`Source Location ID: ${input.sourceLocationId} not found.`)
          );
        }

        const destLoc = await this.warehouseRepo.findLocationById(input.destinationLocationId);
        if (!destLoc) {
          return Result.notFound(
            new Error(`Destination Location ID: ${input.destinationLocationId} not found.`)
          );
        }

        // 2. Resolve source and destination physical stock items with row locking
        const sourceStock = await this.inventoryRepo.findByProductAndLocationWithLock(
          input.productId,
          input.sourceLocationId
        );
        if (!sourceStock) {
          return Result.notFound(new Error('Physical stock does not exist at source location.'));
        }

        let destStock = await this.inventoryRepo.findByProductAndLocationWithLock(
          input.productId,
          input.destinationLocationId
        );
        if (!destStock) {
          // If stock item record does not exist at destination, instantiate a new placeholder
          destStock = StockItem.create({
            id: this.uuidGenerator.generate(),
            locationId: input.destinationLocationId,
            productId: input.productId,
            quantity: 0,
          });
        }

        // 3. Coordinate stock relocation using Domain Service
        const ledgerId = this.uuidGenerator.generate();
        const ledgerEntry = this.stockMovementService.relocate(
          ledgerId,
          product,
          sourceLoc,
          destLoc,
          sourceStock,
          destStock,
          input.quantity,
          this.currentUser.getId()
        );

        // 4. Persist adjusted quantities and append ledger transaction log
        await this.inventoryRepo.save(sourceStock);
        await this.inventoryRepo.save(destStock);
        await this.inventoryRepo.saveLedgerEntry(ledgerEntry);

        // 5. Emit movement event
        await this.eventPublisher.publish({
          eventName: 'InventoryRelocated',
          occurredAt: ledgerEntry.getTransactionTime(),
          payload: {
            ledgerId: ledgerEntry.getId(),
            productId: ledgerEntry.getProductId(),
            sourceLocationId: ledgerEntry.getSourceLocationId(),
            destinationLocationId: ledgerEntry.getDestinationLocationId(),
            quantity: ledgerEntry.getQuantity(),
            operatorId: ledgerEntry.getUserId(),
          },
        });

        return Result.ok<TransferInventoryOutputDTO>({
          ledgerEntryId: ledgerEntry.getId(),
          productId: ledgerEntry.getProductId(),
          sourceLocationId: ledgerEntry.getSourceLocationId()!,
          destinationLocationId: ledgerEntry.getDestinationLocationId()!,
          quantity: ledgerEntry.getQuantity(),
          transactionTime: ledgerEntry.getTransactionTime().toISOString(),
        });
      });
    } catch (error) {
      if (error instanceof WarehouseDomainException || error instanceof InventoryDomainException) {
        return Result.validation(error);
      }
      throw error;
    }
  }
}
