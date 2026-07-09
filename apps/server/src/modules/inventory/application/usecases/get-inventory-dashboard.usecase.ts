import { Result } from '../../../../core/application/result.js';
import {
  IInventoryRepository,
  InventoryDashboardSummary,
} from '../../domain/repositories/inventory.repository.interface.js';
import { IProductRepository } from '../../../product/domain/repositories/product.repository.interface.js';

export interface DashboardIntelligenceReport extends InventoryDashboardSummary {
  reorderSuggestions: {
    productId: string;
    sku: string;
    name: string;
    currentQuantity: number;
    recommendedOrderQuantity: number;
  }[];
  deadStockSkus: {
    productId: string;
    sku: string;
    name: string;
    currentQuantity: number;
  }[];
}

export class GetInventoryDashboardUseCase {
  constructor(
    private readonly inventoryRepo: IInventoryRepository,
    private readonly productRepo: IProductRepository
  ) {}

  public async execute(
    lowStockThreshold: number = 10
  ): Promise<Result<DashboardIntelligenceReport>> {
    const summary = await this.inventoryRepo.getDashboardSummary(lowStockThreshold);

    // Resolve low stock items to build reorder suggestions
    const lowStockAlerts = await this.inventoryRepo.findLowStock(lowStockThreshold);
    const reorderSuggestions = lowStockAlerts.map((item) => ({
      productId: item.productId,
      sku: item.sku,
      name: item.name,
      currentQuantity: item.totalQuantity,
      recommendedOrderQuantity: lowStockThreshold * 2 - item.totalQuantity, // Top off safety buffer
    }));

    // Fordead stock detection (products with 0 stock or matching out of stock list)
    const outOfStock = await this.inventoryRepo.findOutOfStock();
    const deadStockSkus = outOfStock.map((item) => ({
      productId: item.productId,
      sku: item.sku,
      name: item.name,
      currentQuantity: 0,
    }));

    return Result.ok<DashboardIntelligenceReport>({
      ...summary,
      reorderSuggestions,
      deadStockSkus,
    });
  }
}
