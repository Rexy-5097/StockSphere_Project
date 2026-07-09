import { db } from './db.js';
import { ITransactionManager } from '../application/transaction.interface.js';
import { txStorage } from './transaction-context.js';

export class DrizzleTransactionManager implements ITransactionManager {
  public async execute<T>(work: () => Promise<T>): Promise<T> {
    // If we're already inside an active transaction, run the work directly
    const currentTx = txStorage.getStore();
    if (currentTx) {
      return await work();
    }

    return await db.transaction(async (tx) => {
      return await txStorage.run(tx, async () => {
        return await work();
      });
    });
  }
}
