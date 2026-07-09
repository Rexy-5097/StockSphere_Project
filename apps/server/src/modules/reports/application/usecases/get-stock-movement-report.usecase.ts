import type { IAnalyticsRepository } from '../ports/analytics.repository.port.js';
import type { AnalyticsDateFilter, ChartDataset } from '../dtos/analytics.dto.js';

export class GetStockMovementReportUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async execute(filters: AnalyticsDateFilter) {
    const rows = await this.repo.getStockMovements(filters);
    const chart: ChartDataset = {
      labels: rows.map((r) => r.date),
      datasets: [
        {
          label: 'Receipts',
          data: rows.map((r) => r.receipts),
          backgroundColor: rows.map(() => '#10B981'),
        },
        {
          label: 'Dispatches',
          data: rows.map((r) => r.dispatches),
          backgroundColor: rows.map(() => '#EF4444'),
        },
        {
          label: 'Net',
          data: rows.map((r) => r.net),
          backgroundColor: rows.map((r) => (r.net >= 0 ? '#3B82F6' : '#F97316')),
        },
      ],
    };

    const totalReceipts = rows.reduce((s, r) => s + r.receipts, 0);
    const totalDispatches = rows.reduce((s, r) => s + r.dispatches, 0);
    const totalNet = rows.reduce((s, r) => s + r.net, 0);

    return {
      summary: {
        days: rows.length,
        totalReceipts,
        totalDispatches,
        totalAdjustments: rows.reduce((s, r) => s + r.adjustments, 0),
        totalNet,
        dailyMovements: rows,
      },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }
}
