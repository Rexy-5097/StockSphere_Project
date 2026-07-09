import { Result } from '../../../../core/application/result.js';
import { IWarehouseRepository } from '../../domain/repositories/warehouse.repository.interface.js';
import { CreateLocationOutputDTO } from '../dtos/create-location.dto.js';

export class ListLocationsUseCase {
  constructor(private readonly warehouseRepo: IWarehouseRepository) {}

  public async execute(): Promise<Result<CreateLocationOutputDTO[]>> {
    const locations = await this.warehouseRepo.findAllLocations();
    const output = locations.map((loc) => ({
      id: loc.getId(),
      zoneId: loc.getZoneId(),
      code: loc.getCode(),
      maxVolume: loc.getMaxVolume(),
      maxWeight: loc.getMaxWeight(),
    }));
    return Result.ok(output);
  }
}
