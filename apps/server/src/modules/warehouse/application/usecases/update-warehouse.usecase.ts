import { Result } from '../../../../core/application/result.js';
import { IWarehouseRepository } from '../../domain/repositories/warehouse.repository.interface.js';
import { UpdateWarehouseInputDTO } from '../dtos/update-warehouse.dto.js';
import { WarehouseDetailsDTO } from '../dtos/warehouse-details.dto.js';

export class UpdateWarehouseUseCase {
  constructor(private readonly warehouseRepo: IWarehouseRepository) {}

  public async execute(input: UpdateWarehouseInputDTO): Promise<Result<WarehouseDetailsDTO>> {
    const warehouse = await this.warehouseRepo.findById(input.id);
    if (!warehouse) {
      return Result.notFound(new Error(`Warehouse with ID: ${input.id} not found.`));
    }

    if (input.name !== undefined) {
      warehouse.updateName(input.name);
    }
    if (input.address !== undefined) {
      warehouse.updateAddress(input.address);
    }

    await this.warehouseRepo.save(warehouse);

    // Map back to details DTO
    const zones = warehouse.getZones().map((z) => ({
      id: z.getId(),
      warehouseId: z.getWarehouseId(),
      name: z.getName(),
      temperatureZone: z.getTemperatureZone().getValue(),
      locations: z.getLocations().map((l) => ({
        id: l.getId(),
        zoneId: l.getZoneId(),
        code: l.getCode(),
        maxVolume: l.getMaxVolume(),
        maxWeight: l.getMaxWeight(),
      })),
    }));

    return Result.ok<WarehouseDetailsDTO>({
      id: warehouse.getId(),
      name: warehouse.getName(),
      address: warehouse.getAddress(),
      zones,
    });
  }
}
