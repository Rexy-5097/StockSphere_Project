import type { IAnalyticsRepository } from '../ports/analytics.repository.port.js';
import type { AnalyticsDateFilter, ChartDataset } from '../dtos/analytics.dto.js';

export class GetWarehouseSummaryUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async execute(filters: AnalyticsDateFilter) {
    const rows = await this.repo.getWarehouseSummary(filters);
    const chart: ChartDataset = {
      labels: rows.map((r) => r.warehouseName),
      datasets: [
        {
          label: 'Total Quantity',
          data: rows.map((r) => r.totalQuantity),
          backgroundColor: rows.map(() => '#3B82F6'),
        },
        {
          label: 'Active SKUs',
          data: rows.map((r) => r.activeSKUs),
          backgroundColor: rows.map(() => '#10B981'),
        },
      ],
    };
    return {
      summary: { warehouses: rows, totalWarehouses: rows.length },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }
}

export class GetWarehouseUtilizationUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async execute(filters: AnalyticsDateFilter) {
    const rows = await this.repo.getWarehouseUtilization(filters);
    const overallPct = rows.length
      ? +(rows.reduce((s, r) => s + r.utilizationPct, 0) / rows.length).toFixed(2)
      : 0;

    const chart: ChartDataset = {
      labels: rows.map((r) => r.warehouseName),
      datasets: [
        {
          label: 'Volume Utilization %',
          data: rows.map((r) => r.utilizationPct),
          backgroundColor: rows.map((r) =>
            r.utilizationPct >= 90 ? '#EF4444' : r.utilizationPct >= 70 ? '#F59E0B' : '#10B981'
          ),
        },
        {
          label: 'Weight Utilization %',
          data: rows.map((r) => r.weightUtilizationPct),
          backgroundColor: rows.map(() => '#8B5CF6'),
        },
      ],
    };

    return {
      summary: { warehouses: rows, overallUtilizationPct: overallPct },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }
}
