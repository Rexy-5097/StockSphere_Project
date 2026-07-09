import { Result } from '../../../../core/application/result.js';
import { IWarehouseRepository } from '../../domain/repositories/warehouse.repository.interface.js';
import { WarehouseDetailsDTO } from '../dtos/warehouse-details.dto.js';

export class GetWarehouseUseCase {
  constructor(private readonly warehouseRepo: IWarehouseRepository) {}

  public async execute(id: string): Promise<Result<WarehouseDetailsDTO>> {
    const warehouse = await this.warehouseRepo.findById(id);
    if (!warehouse) {
      return Result.notFound(new Error(`Warehouse with ID: ${id} not found.`));
    }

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
