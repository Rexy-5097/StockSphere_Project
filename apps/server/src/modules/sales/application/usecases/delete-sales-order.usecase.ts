import { Result } from '../../../../core/application/result.js';
import { eq } from 'drizzle-orm';
import { db } from '../../../../core/database/db.js';
import { getClient } from '../../../../core/database/transaction-context.js';
import { salesOrders } from '../../infrastructure/persistence/sales.schema.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';

export class DeleteSalesOrderUseCase {
  constructor(private readonly repo: ISalesRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const order = await this.repo.findOrderById(id);
    if (!order) {
      return Result.notFound(new Error(`Sales order with ID: ${id} not found.`));
    }

    if (order.getStatus() !== 'DRAFT') {
      return Result.validation(new Error('Only draft sales orders can be deleted.'));
    }

    try {
      const client = getClient(db);
      await client.update(salesOrders).set({ deletedAt: new Date() }).where(eq(salesOrders.id, id));

      return Result.ok<void>(undefined);
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
