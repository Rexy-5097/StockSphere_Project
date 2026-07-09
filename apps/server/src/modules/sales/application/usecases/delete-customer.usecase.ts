import { Result } from '../../../../core/application/result.js';
import { eq } from 'drizzle-orm';
import { db } from '../../../../core/database/db.js';
import { getClient } from '../../../../core/database/transaction-context.js';
import { customers } from '../../infrastructure/persistence/sales.schema.js';
import { ISalesRepository } from '../../domain/repositories/sales.repository.interface.js';

export class DeleteCustomerUseCase {
  constructor(private readonly repo: ISalesRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const customer = await this.repo.findCustomerById(id);
    if (!customer) {
      return Result.notFound(new Error(`Customer with ID: ${id} not found.`));
    }

    try {
      const client = getClient(db);
      await client.update(customers).set({ deletedAt: new Date() }).where(eq(customers.id, id));

      return Result.ok<void>(undefined);
    } catch (error) {
      return Result.validation(error as Error);
    }
  }
}
