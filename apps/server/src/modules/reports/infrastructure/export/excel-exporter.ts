import ExcelJS from 'exceljs';

export interface ExcelSheetConfig {
  sheetName: string;
  columns: { header: string; key: string; width?: number }[];
  rows: Record<string, unknown>[];
}

/**
 * Excel Exporter — produces a real .xlsx workbook via ExcelJS.
 * Styled header row, auto-width columns, number formatting.
 */
export class ExcelExporter {
  public static async export(title: string, sheets: ExcelSheetConfig[]): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'StockSphere Analytics';
    workbook.created = new Date();

    const HEADER_FILL: ExcelJS.Fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1A365D' }, // Navy blue
    };

    const HEADER_FONT: Partial<ExcelJS.Font> = {
      bold: true,
      color: { argb: 'FFFFFFFF' },
      size: 11,
    };

    const BORDER: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FFD1D5DB' } };
    const CELL_BORDERS = { top: BORDER, left: BORDER, bottom: BORDER, right: BORDER };

    for (const { sheetName, columns, rows } of sheets) {
      const sheet = workbook.addWorksheet(sheetName, {
        views: [{ state: 'frozen', ySplit: 2 }],
      });

      // ── Title row ────────────────────────────────────────────────────────
      sheet.mergeCells(1, 1, 1, columns.length);
      const titleCell = sheet.getCell('A1');
      titleCell.value = `${title} — ${sheetName}`;
      titleCell.font = { bold: true, size: 13, color: { argb: 'FF1A365D' } };
      titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
      sheet.getRow(1).height = 28;

      // ── Column headers ────────────────────────────────────────────────────
      sheet.columns = columns.map((c) => ({
        header: c.header,
        key: c.key,
        width: c.width ?? Math.max(c.header.length + 4, 14),
      }));

      const headerRow = sheet.getRow(2);
      headerRow.values = ['', ...columns.map((c) => c.header)]; // offset for row 2
      sheet.columns.forEach((col, i) => {
        const cell = headerRow.getCell(i + 1);
        cell.value = columns[i]?.header ?? '';
        cell.fill = HEADER_FILL;
        cell.font = HEADER_FONT;
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.border = CELL_BORDERS;
      });
      headerRow.height = 22;

      // ── Data rows ─────────────────────────────────────────────────────────
      rows.forEach((row, idx) => {
        const dataRow = sheet.addRow(columns.map((c) => row[c.key] ?? ''));
        dataRow.eachCell((cell) => {
          cell.border = CELL_BORDERS;
          // Alternating background
          if (idx % 2 === 1) {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFF7F8FA' },
            };
          }
          // Number formatting for numeric values
          const val = cell.value;
          if (typeof val === 'number') {
            cell.numFmt = val % 1 === 0 ? '#,##0' : '#,##0.00';
          }
        });
      });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }
}
