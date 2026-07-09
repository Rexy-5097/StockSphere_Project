import { Result } from '../../../../core/application/result.js';
import { IWarehouseRepository } from '../../domain/repositories/warehouse.repository.interface.js';
import { CreateWarehouseOutputDTO } from '../dtos/create-warehouse.dto.js';

export class ListWarehousesUseCase {
  constructor(private readonly warehouseRepo: IWarehouseRepository) {}

  public async execute(): Promise<Result<CreateWarehouseOutputDTO[]>> {
    const warehouses = await this.warehouseRepo.findAll();
    const output = warehouses.map((wh) => ({
      id: wh.getId(),
      name: wh.getName(),
      address: wh.getAddress(),
    }));
    return Result.ok(output);
  }
}
