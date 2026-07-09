import type { IAnalyticsRepository } from '../ports/analytics.repository.port.js';
import type { AnalyticsDateFilter, ChartDataset } from '../dtos/analytics.dto.js';

export class GetProductSummaryUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async execute(filters: AnalyticsDateFilter) {
    const rows = await this.repo.getProductSummary(filters);
    const chart: ChartDataset = {
      labels: rows.slice(0, 20).map((r) => r.sku),
      datasets: [
        {
          label: 'Total Stock Quantity',
          data: rows.slice(0, 20).map((r) => r.totalQuantity),
          backgroundColor: rows.slice(0, 20).map(() => '#3B82F6'),
        },
      ],
    };
    return {
      summary: {
        totalProducts: rows.length,
        totalQuantity: rows.reduce((s, r) => s + r.totalQuantity, 0),
        items: rows,
      },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }
}

export class GetCategoryDistributionUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async execute(filters: AnalyticsDateFilter) {
    const rows = await this.repo.getCategoryDistribution(filters);
    const chart: ChartDataset = {
      labels: rows.map((r) => r.categoryName),
      datasets: [
        {
          label: 'Stock Quantity by Category',
          data: rows.map((r) => r.totalQuantity),
          backgroundColor: [
            '#3B82F6',
            '#10B981',
            '#F59E0B',
            '#EF4444',
            '#8B5CF6',
            '#F97316',
            '#06B6D4',
            '#EC4899',
          ],
        },
      ],
    };
    return {
      summary: {
        totalCategories: rows.length,
        totalQuantity: rows.reduce((s, r) => s + r.totalQuantity, 0),
        distribution: rows,
      },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }
}

export class GetProductDistributionUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async execute(productId: string) {
    const rows = await this.repo.getProductDistribution(productId);
    const chart: ChartDataset = {
      labels: rows.map((r) => r.warehouseName),
      datasets: [
        {
          label: 'Quantity by Warehouse',
          data: rows.map((r) => r.quantity),
          backgroundColor: rows.map(() => '#8B5CF6'),
        },
      ],
    };
    return {
      summary: {
        productId,
        totalQuantity: rows.reduce((s, r) => s + r.quantity, 0),
        locationCount: rows.length,
        distribution: rows,
      },
      chart,
      generatedAt: new Date().toISOString(),
    };
  }
}
