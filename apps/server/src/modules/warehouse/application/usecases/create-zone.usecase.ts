import { Result } from '../../../../core/application/result.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IWarehouseRepository } from '../../domain/repositories/warehouse.repository.interface.js';
import { Zone } from '../../domain/entities/zone.entity.js';
import { TemperatureZone } from '../../domain/value-objects/temperature-zone.js';
import { CreateZoneInputDTO, CreateZoneOutputDTO } from '../dtos/create-zone.dto.js';

export class CreateZoneUseCase {
  constructor(
    private readonly warehouseRepo: IWarehouseRepository,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async execute(input: CreateZoneInputDTO): Promise<Result<CreateZoneOutputDTO>> {
    const warehouse = await this.warehouseRepo.findById(input.warehouseId);
    if (!warehouse) {
      return Result.notFound(new Error(`Warehouse with ID: ${input.warehouseId} not found.`));
    }

    const zoneId = this.uuidGenerator.generate();
    const zone = Zone.create({
      id: zoneId,
      warehouseId: input.warehouseId,
      name: input.name,
      temperatureZone: TemperatureZone.from(input.temperatureZone),
    });

    warehouse.addZone(zone);
    await this.warehouseRepo.save(warehouse);

    return Result.ok<CreateZoneOutputDTO>({
      id: zone.getId(),
      warehouseId: zone.getWarehouseId(),
      name: zone.getName(),
      temperatureZone: zone.getTemperatureZone().getValue(),
    });
  }
}
