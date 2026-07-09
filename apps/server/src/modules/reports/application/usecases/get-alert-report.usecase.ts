import type { IAnalyticsRepository } from '../ports/analytics.repository.port.js';
import type { AnalyticsDateFilter, ChartDataset } from '../dtos/analytics.dto.js';

export class GetAlertReportUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async executeLowStock(filters: AnalyticsDateFilter, threshold = 10) {
    const rows = await this.repo.getLowStock(threshold, filters);
    const chart: ChartDataset = {
      labels: rows.slice(0, 20).map((r) => r.sku),
      datasets: [
        {
          label: 'Low Stock Quantity',
          data: rows.slice(0, 20).map((r) => r.totalQuantity),
          backgroundColor: rows.slice(0, 20).map(() => '#F59E0B'),
        },
      ],
    };
    return {
      summary: { count: rows.length, threshold, items: rows },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }

  public async executeOutOfStock(filters: AnalyticsDateFilter) {
    const rows = await this.repo.getOutOfStock(filters);
    const chart: ChartDataset = {
      labels: [],
      datasets: [
        {
          label: 'Out of Stock SKUs',
          data: [rows.length],
          backgroundColor: ['#EF4444'],
        },
      ],
    };
    return {
      summary: { count: rows.length, items: rows },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }

  public async executeDeadStock(filters: AnalyticsDateFilter) {
    const rows = await this.repo.getDeadStock(filters);
    const chart: ChartDataset = {
      labels: rows.slice(0, 20).map((r) => r.sku),
      datasets: [
        {
          label: 'Dead Stock Quantity',
          data: rows.slice(0, 20).map((r) => r.totalQuantity),
          backgroundColor: rows.slice(0, 20).map(() => '#6B7280'),
        },
      ],
    };
    return {
      summary: {
        count: rows.length,
        totalDeadQuantity: rows.reduce((s, r) => s + r.totalQuantity, 0),
        items: rows,
      },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }
}
