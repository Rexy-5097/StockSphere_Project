import type { IAnalyticsRepository } from '../ports/analytics.repository.port.js';
import type { AnalyticsDateFilter, ChartDataset } from '../dtos/analytics.dto.js';

export class GetInventoryReportUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async execute(filters: AnalyticsDateFilter) {
    const rows = await this.repo.getInventorySnapshot(filters);

    const chart: ChartDataset = {
      labels: rows.slice(0, 20).map((r) => r.sku),
      datasets: [
        {
          label: 'Stock Quantity',
          data: rows.slice(0, 20).map((r) => r.totalQuantity),
          backgroundColor: rows.slice(0, 20).map(() => '#3B82F6'),
        },
      ],
    };

    return {
      summary: {
        totalSKUs: rows.length,
        totalQuantity: rows.reduce((s, r) => s + r.totalQuantity, 0),
        items: rows,
      },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }
}
