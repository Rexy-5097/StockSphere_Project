import { pino } from 'pino';

export interface MetricEntry {
  repositoryName: string;
  operationName: string;
  durationMs: number;
  success: boolean;
  timestamp: string;
}

export class RepositoryMetricsCollector {
  private static metrics: MetricEntry[] = [];
  private static logger = pino({ name: 'repository-metrics' });

  public static record(
    repositoryName: string,
    operationName: string,
    durationMs: number,
    success: boolean
  ): void {
    const entry: MetricEntry = {
      repositoryName,
      operationName,
      durationMs,
      success,
      timestamp: new Date().toISOString(),
    };

    // Store in-memory buffer (cap at 1000 items)
    this.metrics.push(entry);
    if (this.metrics.length > 1000) {
      this.metrics.shift();
    }

    // Log metrics
    this.logger.info(
      { repositoryName, operationName, durationMs, success },
      `Repository metrics: ${repositoryName}.${operationName} finished in ${durationMs}ms with success=${success}`
    );
  }

  public static getMetrics(): MetricEntry[] {
    return [...this.metrics];
  }

  public static clear(): void {
    this.metrics = [];
  }

  public static formatPrometheusMetrics(): string {
    const lines: string[] = [];

    lines.push(
      '# HELP repository_operation_duration_ms Duration of repository operations in milliseconds'
    );
    lines.push('# TYPE repository_operation_duration_ms gauge');

    const latestByOp = new Map<string, MetricEntry>();
    for (const m of this.metrics) {
      const key = `${m.repositoryName}::${m.operationName}::${m.success}`;
      latestByOp.set(key, m);
    }

    for (const m of latestByOp.values()) {
      lines.push(
        `repository_operation_duration_ms{repository="${m.repositoryName}",operation="${m.operationName}",success="${m.success}"} ${m.durationMs}`
      );
    }

    return lines.join('\n') + '\n';
  }
}

export function MeasurePerformance() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return function (originalMethod: any, context: ClassMethodDecoratorContext) {
    const propertyKey = String(context.name);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return async function (this: any, ...args: any[]) {
      const start = performance.now();
      let success = true;
      try {
        return await originalMethod.apply(this, args);
      } catch (error) {
        success = false;
        throw error;
      } finally {
        const end = performance.now();
        const duration = Math.round(end - start);
        RepositoryMetricsCollector.record(
          this?.constructor?.name || 'UnknownRepository',
          propertyKey,
          duration,
          success
        );
      }
    };
  };
}
