import { Result } from '../../../../core/application/result.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { IWarehouseRepository } from '../../domain/repositories/warehouse.repository.interface.js';
import { Location } from '../../domain/entities/location.entity.js';
import { CreateLocationInputDTO, CreateLocationOutputDTO } from '../dtos/create-location.dto.js';

export class CreateLocationUseCase {
  constructor(
    private readonly warehouseRepo: IWarehouseRepository,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async execute(input: CreateLocationInputDTO): Promise<Result<CreateLocationOutputDTO>> {
    // 1. Verify code uniqueness
    const existing = await this.warehouseRepo.findLocationByCode(input.code);
    if (existing) {
      return Result.conflict(new Error(`Location with code ${input.code} already exists.`));
    }

    // 2. Instantiate domain Location (runs layout coordinates checks)
    const locId = this.uuidGenerator.generate();
    const location = Location.create({
      id: locId,
      zoneId: input.zoneId,
      code: input.code,
      maxVolume: input.maxVolume,
      maxWeight: input.maxWeight,
    });

    await this.warehouseRepo.saveLocation(location);

    return Result.ok<CreateLocationOutputDTO>({
      id: location.getId(),
      zoneId: location.getZoneId(),
      code: location.getCode(),
      maxVolume: location.getMaxVolume(),
      maxWeight: location.getMaxWeight(),
    });
  }
}
