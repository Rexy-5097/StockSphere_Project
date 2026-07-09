/**
 * CSV Exporter — RFC 4180 compliant
 * Pure TypeScript, zero dependencies.
 */
export class CsvExporter {
  public static export(columns: string[], rows: Record<string, unknown>[]): string {
    const escape = (v: unknown): string => {
      const str = v == null ? '' : String(v);
      // Wrap in quotes if contains comma, quote, or newline
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const header = columns.map(escape).join(',');
    const body = rows.map((row) => columns.map((col) => escape(row[col])).join(',')).join('\r\n');

    return `${header}\r\n${body}`;
  }
}
