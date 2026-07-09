import type { IAnalyticsRepository } from '../ports/analytics.repository.port.js';
import type { AnalyticsDateFilter, ChartDataset } from '../dtos/analytics.dto.js';

export class GetAbcAnalysisUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async execute(filters: AnalyticsDateFilter) {
    const rows = await this.repo.getAbcAnalysis(filters);

    const classA = rows.filter((r) => r.abcClass === 'A');
    const classB = rows.filter((r) => r.abcClass === 'B');
    const classC = rows.filter((r) => r.abcClass === 'C');

    const chart: ChartDataset = {
      labels: ['Class A (Top 80%)', 'Class B (Next 15%)', 'Class C (Remaining 5%)'],
      datasets: [
        {
          label: 'Product Count by ABC Class',
          data: [classA.length, classB.length, classC.length],
          backgroundColor: ['#10B981', '#F59E0B', '#EF4444'],
        },
      ],
    };

    return {
      summary: {
        total: rows.length,
        classA: { count: classA.length, products: classA },
        classB: { count: classB.length, products: classB },
        classC: { count: classC.length, products: classC },
      },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }
}

export class GetXyzAnalysisUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async execute(filters: AnalyticsDateFilter) {
    const rows = await this.repo.getXyzAnalysis(filters);

    const classX = rows.filter((r) => r.xyzClass === 'X');
    const classY = rows.filter((r) => r.xyzClass === 'Y');
    const classZ = rows.filter((r) => r.xyzClass === 'Z');

    const chart: ChartDataset = {
      labels: ['Class X (Stable CV<0.5)', 'Class Y (Variable 0.5-1.0)', 'Class Z (Erratic >1.0)'],
      datasets: [
        {
          label: 'Product Count by XYZ Class',
          data: [classX.length, classY.length, classZ.length],
          backgroundColor: ['#3B82F6', '#F59E0B', '#EF4444'],
        },
      ],
    };

    return {
      summary: {
        total: rows.length,
        classX: { count: classX.length, products: classX },
        classY: { count: classY.length, products: classY },
        classZ: { count: classZ.length, products: classZ },
      },
      chart,
      generatedAt: new Date().toISOString(),
      filters,
    };
  }
}
