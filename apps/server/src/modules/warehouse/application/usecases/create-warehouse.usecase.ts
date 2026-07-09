import { Result } from '../../../../core/application/result.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IWarehouseRepository } from '../../domain/repositories/warehouse.repository.interface.js';
import { Warehouse } from '../../domain/entities/warehouse.entity.js';
import { CreateWarehouseInputDTO, CreateWarehouseOutputDTO } from '../dtos/create-warehouse.dto.js';

export class CreateWarehouseUseCase {
  constructor(
    private readonly warehouseRepo: IWarehouseRepository,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async execute(input: CreateWarehouseInputDTO): Promise<Result<CreateWarehouseOutputDTO>> {
    if (!input.name || input.name.trim() === '') {
      return Result.validation(new Error('Warehouse name is required and cannot be empty.'));
    }

    const newId = this.uuidGenerator.generate();
    const warehouse = Warehouse.create({
      id: newId,
      name: input.name,
      address: input.address,
    });

    await this.warehouseRepo.save(warehouse);

    return Result.ok<CreateWarehouseOutputDTO>({
      id: warehouse.getId(),
      name: warehouse.getName(),
      address: warehouse.getAddress(),
    });
  }
}
