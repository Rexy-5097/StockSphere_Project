import PDFDocument from 'pdfkit';

export interface PdfReportConfig {
  title: string;
  subtitle?: string;
  filters?: Record<string, string>;
  columns: { header: string; key: string; width: number }[];
  rows: Record<string, unknown>[];
  generatedAt?: string;
}

/**
 * PDF Exporter — produces a real formatted PDF via PDFKit.
 * Returns a Buffer for Fastify streaming response.
 */
export class PdfExporter {
  // Brand colours
  private static readonly NAVY = '#1A365D';
  private static readonly ACCENT = '#3B82F6';
  private static readonly GREY_LIGHT = '#F7F8FA';
  private static readonly GREY_TEXT = '#6B7280';
  private static readonly ROW_ALT = '#EFF6FF';

  public static async export(config: PdfReportConfig): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margin: 36,
        info: {
          Title: config.title,
          Author: 'StockSphere Analytics Engine',
          CreationDate: new Date(),
        },
      });

      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - 72; // account for margins

      // ── Header bar ────────────────────────────────────────────────────────
      doc.rect(36, 36, doc.page.width - 72, 60).fill(PdfExporter.NAVY);
      doc
        .fillColor('#FFFFFF')
        .fontSize(18)
        .font('Helvetica-Bold')
        .text('StockSphere', 52, 50, { continued: true })
        .fillColor(PdfExporter.ACCENT)
        .text(' Analytics', { continued: false });
      doc.fillColor('#FFFFFF').fontSize(11).font('Helvetica').text(config.title, 52, 72);

      // ── Metadata band ─────────────────────────────────────────────────────
      doc.rect(36, 96, doc.page.width - 72, 28).fill(PdfExporter.GREY_LIGHT);
      doc
        .fillColor(PdfExporter.GREY_TEXT)
        .fontSize(8)
        .font('Helvetica')
        .text(`Generated: ${config.generatedAt ?? new Date().toISOString()}`, 52, 105, {
          continued: true,
        });

      if (config.filters && Object.keys(config.filters).length > 0) {
        const filterStr = Object.entries(config.filters)
          .map(([k, v]) => `${k}: ${v}`)
          .join('  |  ');
        doc.text(`   Filters: ${filterStr}`);
      } else {
        doc.text('');
      }

      // ── Table ─────────────────────────────────────────────────────────────
      const tableTop = 138;
      const rowHeight = 18;
      const totalColWidth = config.columns.reduce((s, c) => s + c.width, 0);
      const scale = pageWidth / totalColWidth;

      // Header row
      let x = 36;
      doc.rect(36, tableTop, pageWidth, rowHeight).fill(PdfExporter.NAVY);
      config.columns.forEach((col) => {
        const colW = col.width * scale;
        doc
          .fillColor('#FFFFFF')
          .fontSize(8)
          .font('Helvetica-Bold')
          .text(col.header, x + 4, tableTop + 5, { width: colW - 8, ellipsis: true });
        x += colW;
      });

      // Data rows
      let y = tableTop + rowHeight;
      config.rows.slice(0, 400).forEach((row, idx) => {
        // LIMIT guard for PDF
        if (y + rowHeight > doc.page.height - 60) {
          doc.addPage({ size: 'A4', layout: 'landscape', margin: 36 });
          y = 36;
        }
        const bgColor = idx % 2 === 0 ? '#FFFFFF' : PdfExporter.ROW_ALT;
        doc.rect(36, y, pageWidth, rowHeight).fill(bgColor);

        x = 36;
        config.columns.forEach((col) => {
          const colW = col.width * scale;
          const val = row[col.key] ?? '';
          doc
            .fillColor('#1F2937')
            .fontSize(7.5)
            .font('Helvetica')
            .text(String(val), x + 4, y + 5, { width: colW - 8, ellipsis: true });
          x += colW;
        });
        y += rowHeight;
      });

      // ── Footer ────────────────────────────────────────────────────────────
      const range = doc.bufferedPageRange();
      for (let i = 0; i < range.count; i++) {
        doc.switchToPage(range.start + i);
        doc.rect(36, doc.page.height - 30, pageWidth, 1).fill('#E5E7EB');
        doc
          .fillColor(PdfExporter.GREY_TEXT)
          .fontSize(7)
          .font('Helvetica')
          .text(
            `StockSphere Analytics  •  Confidential  •  Page ${i + 1} of ${range.count}`,
            36,
            doc.page.height - 24,
            { align: 'center', width: pageWidth }
          );
      }

      doc.end();
    });
  }
}
