import type { IAnalyticsRepository } from '../ports/analytics.repository.port.js';
import type { AnalyticsDateFilter } from '../dtos/analytics.dto.js';
import { CsvExporter } from '../../infrastructure/export/csv-exporter.js';
import { ExcelExporter } from '../../infrastructure/export/excel-exporter.js';
import { PdfExporter } from '../../infrastructure/export/pdf-exporter.js';

export type ExportFormat = 'csv' | 'excel' | 'pdf';
export type ExportReport =
  | 'inventory'
  | 'low-stock'
  | 'out-of-stock'
  | 'dead-stock'
  | 'abc-analysis'
  | 'xyz-analysis'
  | 'movements'
  | 'warehouse';

export interface ExportInput {
  report: ExportReport;
  format: ExportFormat;
  filters: AnalyticsDateFilter;
}

export interface ExportOutput {
  buffer: Buffer;
  filename: string;
  mimeType: string;
}

const MIME_TYPES: Record<ExportFormat, string> = {
  csv: 'text/csv',
  excel: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};

const EXTENSIONS: Record<ExportFormat, string> = {
  csv: 'csv',
  excel: 'xlsx',
  pdf: 'pdf',
};

export class GetExportUseCase {
  constructor(private readonly repo: IAnalyticsRepository) {}

  public async execute(input: ExportInput): Promise<ExportOutput> {
    const { report, format, filters } = input;
    const { columns, rows, title } = await this.buildDataset(report, filters);

    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `stocksphere-${report}-${ts}.${EXTENSIONS[format]}`;

    let buffer: Buffer;

    if (format === 'csv') {
      const csv = CsvExporter.export(
        columns.map((c) => c.key),
        rows
      );
      buffer = Buffer.from(csv, 'utf-8');
    } else if (format === 'excel') {
      buffer = await ExcelExporter.export(title, [{ sheetName: title, columns, rows }]);
    } else {
      buffer = await PdfExporter.export({
        title,
        filters: Object.fromEntries(
          Object.entries(filters)
            .filter(([, v]) => v != null)
            .map(([k, v]) => [k, String(v)])
        ),
        columns,
        rows,
        generatedAt: new Date().toISOString(),
      });
    }

    return { buffer, filename, mimeType: MIME_TYPES[format] };
  }

  private async buildDataset(
    report: ExportReport,
    filters: AnalyticsDateFilter
  ): Promise<{
    columns: { header: string; key: string; width: number }[];
    rows: Record<string, unknown>[];
    title: string;
  }> {
    switch (report) {
      case 'inventory': {
        const rows = await this.repo.getInventorySnapshot(filters);
        return {
          title: 'Inventory Snapshot',
          columns: [
            { header: 'SKU', key: 'sku', width: 15 },
            { header: 'Product Name', key: 'name', width: 30 },
            { header: 'Category', key: 'categoryName', width: 20 },
            { header: 'Total Quantity', key: 'totalQuantity', width: 15 },
            { header: 'Active Locations', key: 'locationCount', width: 18 },
          ],
          rows: rows as unknown as Record<string, unknown>[],
        };
      }

      case 'low-stock': {
        const rows = await this.repo.getLowStock(10, filters);
        return {
          title: 'Low Stock Report',
          columns: [
            { header: 'SKU', key: 'sku', width: 15 },
            { header: 'Product Name', key: 'name', width: 30 },
            { header: 'Category', key: 'categoryName', width: 20 },
            { header: 'Current Quantity', key: 'totalQuantity', width: 18 },
          ],
          rows: rows as unknown as Record<string, unknown>[],
        };
      }

      case 'out-of-stock': {
        const rows = await this.repo.getOutOfStock(filters);
        return {
          title: 'Out of Stock Report',
          columns: [
            { header: 'SKU', key: 'sku', width: 15 },
            { header: 'Product Name', key: 'name', width: 30 },
            { header: 'Category', key: 'categoryName', width: 20 },
          ],
          rows: rows as unknown as Record<string, unknown>[],
        };
      }

      case 'dead-stock': {
        const rows = await this.repo.getDeadStock(filters);
        return {
          title: 'Dead Stock Report',
          columns: [
            { header: 'SKU', key: 'sku', width: 15 },
            { header: 'Product Name', key: 'name', width: 30 },
            { header: 'Category', key: 'categoryName', width: 20 },
            { header: 'Quantity', key: 'totalQuantity', width: 12 },
            { header: 'Last Movement', key: 'lastMovementDate', width: 22 },
          ],
          rows: rows as unknown as Record<string, unknown>[],
        };
      }

      case 'abc-analysis': {
        const rows = await this.repo.getAbcAnalysis(filters);
        return {
          title: 'ABC Analysis',
          columns: [
            { header: 'SKU', key: 'sku', width: 15 },
            { header: 'Product Name', key: 'name', width: 30 },
            { header: 'Units Moved', key: 'movedQty', width: 14 },
            { header: 'Cumulative %', key: 'cumulativePct', width: 14 },
            { header: 'Class', key: 'abcClass', width: 8 },
          ],
          rows: rows as unknown as Record<string, unknown>[],
        };
      }

      case 'xyz-analysis': {
        const rows = await this.repo.getXyzAnalysis(filters);
        return {
          title: 'XYZ Analysis',
          columns: [
            { header: 'SKU', key: 'sku', width: 15 },
            { header: 'Product Name', key: 'name', width: 30 },
            { header: 'Mean Demand', key: 'meanDemand', width: 14 },
            { header: 'Std Dev', key: 'stddevDemand', width: 12 },
            { header: 'CV', key: 'coefficientOfVariation', width: 10 },
            { header: 'Class', key: 'xyzClass', width: 8 },
          ],
          rows: rows as unknown as Record<string, unknown>[],
        };
      }

      case 'movements': {
        const rows = await this.repo.getStockMovements(filters);
        return {
          title: 'Stock Movements',
          columns: [
            { header: 'Date', key: 'date', width: 14 },
            { header: 'Receipts', key: 'receipts', width: 12 },
            { header: 'Dispatches', key: 'dispatches', width: 12 },
            { header: 'Adjustments', key: 'adjustments', width: 14 },
            { header: 'Net', key: 'net', width: 10 },
          ],
          rows: rows as unknown as Record<string, unknown>[],
        };
      }

      case 'warehouse': {
        const rows = await this.repo.getWarehouseSummary(filters);
        return {
          title: 'Warehouse Summary',
          columns: [
            { header: 'Warehouse', key: 'warehouseName', width: 25 },
            { header: 'Zones', key: 'totalZones', width: 10 },
            { header: 'Locations', key: 'totalLocations', width: 12 },
            { header: 'Active SKUs', key: 'activeSKUs', width: 12 },
            { header: 'Total Quantity', key: 'totalQuantity', width: 14 },
          ],
          rows: rows as unknown as Record<string, unknown>[],
        };
      }

      default:
        throw new Error(`Unsupported report type: ${report}`);
    }
  }
}
