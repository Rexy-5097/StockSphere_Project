import type { IAnalyticsRepository } from '../ports/analytics.repository.port.js';
import type { ExecutiveDashboardSummary, ChartDataset } from '../dtos/analytics.dto.js';

export interface ExecutiveDashboardOutput {
  summary: ExecutiveDashboardSummary;
  chart: ChartDataset;
  generatedAt: string;
}

export class GetExecutiveDashboardUseCase {
  constructor(private readonly analyticsRepo: IAnalyticsRepository) {}

  public async execute(lowStockThreshold = 10): Promise<ExecutiveDashboardOutput> {
    // 3 optimized round trips (not 15)
    const [counts, movements, topProducts, recentActivities, utilization, turnover] =
      await Promise.all([
        this.analyticsRepo.getDashboardCounts(),
        this.analyticsRepo.getDashboardMovements(lowStockThreshold),
        this.analyticsRepo.getDashboardTopProducts(),
        this.analyticsRepo.getDashboardRecentActivities(),
        this.analyticsRepo.getOverallUtilization(),
        this.analyticsRepo.getOverallTurnover(),
      ]);

    const summary: ExecutiveDashboardSummary = {
      totalProducts: counts.totalProducts,
      totalCategories: counts.totalCategories,
      totalWarehouses: counts.totalWarehouses,
      totalInventoryUnits: counts.totalUnits,
      inventoryValue: counts.inventoryValue,
      lowStockCount: counts.lowStockCount,
      outOfStockCount: counts.outOfStockCount,
      deadStockCount: movements.deadStockCount,
      fastMovingCount: movements.fastMovingCount,
      slowMovingCount: movements.slowMovingCount,
      warehouseUtilizationPct: utilization,
      inventoryTurnover: turnover,
      topProducts,
      recentActivities,
    };

    const chart: ChartDataset = {
      labels: [
        'Total Units',
        'Low Stock',
        'Out of Stock',
        'Dead Stock',
        'Fast Moving',
        'Slow Moving',
      ],
      datasets: [
        {
          label: 'Inventory Health Overview',
          data: [
            counts.totalUnits,
            counts.lowStockCount,
            counts.outOfStockCount,
            movements.deadStockCount,
            movements.fastMovingCount,
            movements.slowMovingCount,
          ],
          backgroundColor: ['#3B82F6', '#F59E0B', '#EF4444', '#6B7280', '#10B981', '#F97316'],
        },
      ],
    };

    return { summary, chart, generatedAt: new Date().toISOString() };
  }
}
