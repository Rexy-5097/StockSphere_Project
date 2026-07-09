import { Result } from '../../../../core/application/result.js';
import { IWarehouseRepository } from '../../domain/repositories/warehouse.repository.interface.js';

export class DeleteWarehouseUseCase {
  constructor(private readonly warehouseRepo: IWarehouseRepository) {}

  public async execute(id: string): Promise<Result<void>> {
    const warehouse = await this.warehouseRepo.findById(id);
    if (!warehouse) {
      return Result.notFound(new Error(`Warehouse with ID: ${id} not found.`));
    }

    await this.warehouseRepo.delete(id);
    return Result.ok(undefined);
  }
}
