import type { IAnalyticsRepository } from '../ports/analytics.repository.port.js';
import type { AnalyticsDateFilter, ChartDataset } from '../dtos/analytics.dto.js';

export class GetInventoryAgingUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async execute(filters: AnalyticsDateFilter) {
    const rows = await this.repo.getInventoryAging(filters);
    const chart: ChartDataset = {
      labels: rows.map((r) => r.ageBucket),
      datasets: [
        {
          label: 'Total Quantity by Age',
          data: rows.map((r) => r.totalQuantity),
          backgroundColor: ['#10B981', '#F59E0B', '#F97316', '#EF4444'],
        },
      ],
    };
    return {
      summary: { buckets: rows, totalItems: rows.reduce((s, r) => s + r.itemCount, 0) },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }
}

export class GetInventoryTurnoverUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async execute(filters: AnalyticsDateFilter) {
    const rows = await this.repo.getInventoryTurnover(filters);
    const chart: ChartDataset = {
      labels: rows.slice(0, 20).map((r) => r.sku),
      datasets: [
        {
          label: 'Turnover Ratio',
          data: rows.slice(0, 20).map((r) => r.turnoverRatio),
          backgroundColor: rows.slice(0, 20).map(() => '#8B5CF6'),
        },
      ],
    };
    return {
      summary: {
        items: rows,
        avgTurnover: rows.length
          ? +(rows.reduce((s, r) => s + r.turnoverRatio, 0) / rows.length).toFixed(2)
          : 0,
      },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }
}
