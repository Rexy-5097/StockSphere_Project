import type { IAnalyticsRepository } from '../ports/analytics.repository.port.js';
import type { AnalyticsDateFilter, ChartDataset } from '../dtos/analytics.dto.js';

export class GetVelocityReportUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async executeFastMoving(filters: AnalyticsDateFilter, threshold = 1.0) {
    const rows = await this.repo.getFastMovingProducts(filters, threshold);
    const chart: ChartDataset = {
      labels: rows.slice(0, 20).map((r) => r.sku),
      datasets: [
        {
          label: 'Velocity (units/day)',
          data: rows.slice(0, 20).map((r) => r.velocityPerDay),
          backgroundColor: rows.slice(0, 20).map(() => '#10B981'),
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

  public async executeSlowMoving(filters: AnalyticsDateFilter, threshold = 0.1) {
    const rows = await this.repo.getSlowMovingProducts(filters, threshold);
    const chart: ChartDataset = {
      labels: rows.slice(0, 20).map((r) => r.sku),
      datasets: [
        {
          label: 'Velocity (units/day)',
          data: rows.slice(0, 20).map((r) => r.velocityPerDay),
          backgroundColor: rows.slice(0, 20).map(() => '#F97316'),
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
}
