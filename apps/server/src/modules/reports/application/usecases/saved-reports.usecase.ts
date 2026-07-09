import { db } from '../../../../core/database/db.js';
import { savedReports } from '../../infrastructure/persistence/saved-reports.schema.js';
import { eq } from 'drizzle-orm';

export interface SaveReportInput {
  name: string;
  reportType: string;
  filters: Record<string, unknown>;
  createdBy?: string;
}

export class SavedReportsUseCase {
  public async save(input: SaveReportInput) {
    const [row] = await db
      .insert(savedReports)
      .values({
        name: input.name,
        reportType: input.reportType,
        filters: input.filters,
        createdBy: input.createdBy ?? null,
      })
      .returning();
    return row;
  }

  public async list() {
    return db.select().from(savedReports).orderBy(savedReports.createdAt);
  }

  public async findById(id: string) {
    const [row] = await db.select().from(savedReports).where(eq(savedReports.id, id));
    return row ?? null;
  }

  public async delete(id: string) {
    await db.delete(savedReports).where(eq(savedReports.id, id));
  }

  public async touchLastRunAt(id: string) {
    await db.update(savedReports).set({ lastRunAt: new Date() }).where(eq(savedReports.id, id));
  }
}
