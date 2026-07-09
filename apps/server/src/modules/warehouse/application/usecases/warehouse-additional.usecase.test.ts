import { describe, it, expect, vi } from 'vitest';
import { ListWarehousesUseCase } from './list-warehouses.usecase.js';
import { GetWarehouseUseCase } from './get-warehouse.usecase.js';
import { UpdateWarehouseUseCase } from './update-warehouse.usecase.js';
import { DeleteWarehouseUseCase } from './delete-warehouse.usecase.js';
import { CreateZoneUseCase } from './create-zone.usecase.js';
import { CreateLocationUseCase } from './create-location.usecase.js';
import { ListLocationsUseCase } from './list-locations.usecase.js';
import { IWarehouseRepository } from '../../domain/repositories/warehouse.repository.interface.js';
import { Warehouse } from '../../domain/entities/warehouse.entity.js';
import { Zone } from '../../domain/entities/zone.entity.js';
import { Location } from '../../domain/entities/location.entity.js';
import { TemperatureZone } from '../../domain/value-objects/temperature-zone.js';
import { MockUUIDGenerator } from '../../../../core/application/mocks.js';

describe('Warehouse Context Additional Use Cases Unit Tests', () => {
  const dummyWarehouse = Warehouse.create({
    id: 'wh-123',
    name: 'Main Depot',
    address: '100 Road St',
  });

  const dummyZone = Zone.create({
    id: 'zone-123',
    warehouseId: 'wh-123',
    name: 'Ambient Storage',
    temperatureZone: TemperatureZone.from('AMBIENT'),
  });
  dummyWarehouse.addZone(dummyZone);

  it('should list all warehouses', async () => {
    const mockRepo: IWarehouseRepository = {
      findById: vi.fn(),
      findAll: vi.fn().mockResolvedValue([dummyWarehouse]),
      save: vi.fn(),
      delete: vi.fn(),
      findLocationByCode: vi.fn(),
      findLocationById: vi.fn(),
      findAllLocations: vi.fn(),
      saveLocation: vi.fn(),
    };

    const useCase = new ListWarehousesUseCase(mockRepo);
    const result = await useCase.execute();

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue()).toHaveLength(1);
    expect(result.getValue()[0].name).toBe('Main Depot');
  });

  it('should retrieve a single warehouse by ID', async () => {
    const mockRepo: IWarehouseRepository = {
      findById: vi.fn().mockResolvedValue(dummyWarehouse),
      findAll: vi.fn(),
      save: vi.fn(),
      delete: vi.fn(),
      findLocationByCode: vi.fn(),
      findLocationById: vi.fn(),
      findAllLocations: vi.fn(),
      saveLocation: vi.fn(),
    };

    const useCase = new GetWarehouseUseCase(mockRepo);
    const result = await useCase.execute('wh-123');

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue().id).toBe('wh-123');
    expect(result.getValue().zones).toHaveLength(1);
  });

  it('should update warehouse credentials', async () => {
    const whToUpdate = Warehouse.create({ id: 'wh-1', name: 'Old Name' });
    const mockRepo: IWarehouseRepository = {
      findById: vi.fn().mockResolvedValue(whToUpdate),
      findAll: vi.fn(),
      save: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn(),
      findLocationByCode: vi.fn(),
      findLocationById: vi.fn(),
      findAllLocations: vi.fn(),
      saveLocation: vi.fn(),
    };

    const useCase = new UpdateWarehouseUseCase(mockRepo);
    const result = await useCase.execute({ id: 'wh-1', name: 'New Name', address: 'New Addr' });

    expect(result.isSuccess()).toBe(true);
    expect(whToUpdate.getName()).toBe('New Name');
    expect(whToUpdate.getAddress()).toBe('New Addr');
    expect(mockRepo.save).toHaveBeenCalledOnce();
  });

  it('should delete warehouse', async () => {
    const mockRepo: IWarehouseRepository = {
      findById: vi.fn().mockResolvedValue(dummyWarehouse),
      findAll: vi.fn(),
      save: vi.fn(),
      delete: vi.fn().mockResolvedValue(undefined),
      findLocationByCode: vi.fn(),
      findLocationById: vi.fn(),
      findAllLocations: vi.fn(),
      saveLocation: vi.fn(),
    };

    const useCase = new DeleteWarehouseUseCase(mockRepo);
    const result = await useCase.execute('wh-123');

    expect(result.isSuccess()).toBe(true);
    expect(mockRepo.delete).toHaveBeenCalledWith('wh-123');
  });

  it('should create zone under warehouse', async () => {
    const mockRepo: IWarehouseRepository = {
      findById: vi.fn().mockResolvedValue(dummyWarehouse),
      findAll: vi.fn(),
      save: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn(),
      findLocationByCode: vi.fn(),
      findLocationById: vi.fn(),
      findAllLocations: vi.fn(),
      saveLocation: vi.fn(),
    };

    const useCase = new CreateZoneUseCase(mockRepo, new MockUUIDGenerator('zone'));
    const result = await useCase.execute({
      warehouseId: 'wh-123',
      name: 'Chilled Zone',
      temperatureZone: 'CHILLED',
    });

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue().name).toBe('Chilled Zone');
    expect(result.getValue().temperatureZone).toBe('CHILLED');
  });

  it('should create location bin successfully', async () => {
    const mockRepo: IWarehouseRepository = {
      findById: vi.fn(),
      findAll: vi.fn(),
      save: vi.fn(),
      delete: vi.fn(),
      findLocationByCode: vi.fn().mockResolvedValue(null),
      findLocationById: vi.fn(),
      findAllLocations: vi.fn(),
      saveLocation: vi.fn().mockResolvedValue(undefined),
    };

    const useCase = new CreateLocationUseCase(mockRepo, new MockUUIDGenerator('loc'));
    const result = await useCase.execute({
      zoneId: 'zone-123',
      code: 'A01-R01-S01-B01',
      maxVolume: 10,
      maxWeight: 100,
    });

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue().code).toBe('A01-R01-S01-B01');
    expect(mockRepo.saveLocation).toHaveBeenCalledOnce();
  });

  it('should return conflict when creating location with already registered code', async () => {
    const existingLoc = Location.create({
      id: 'loc-1',
      zoneId: 'zone-123',
      code: 'A01-R01-S01-B01',
      maxVolume: 10,
      maxWeight: 100,
    });
    const mockRepo: IWarehouseRepository = {
      findById: vi.fn(),
      findAll: vi.fn(),
      save: vi.fn(),
      delete: vi.fn(),
      findLocationByCode: vi.fn().mockResolvedValue(existingLoc),
      findLocationById: vi.fn(),
      findAllLocations: vi.fn(),
      saveLocation: vi.fn(),
    };

    const useCase = new CreateLocationUseCase(mockRepo, new MockUUIDGenerator());
    const result = await useCase.execute({
      zoneId: 'zone-123',
      code: 'A01-R01-S01-B01',
      maxVolume: 10,
      maxWeight: 100,
    });

    expect(result.isFailure()).toBe(true);
    expect(result.getType()).toBe('CONFLICT');
  });

  it('should list all locations', async () => {
    const mockLoc = Location.create({
      id: 'loc-1',
      zoneId: 'zone-123',
      code: 'A01-R01-S01-B01',
      maxVolume: 10,
      maxWeight: 100,
    });
    const mockRepo: IWarehouseRepository = {
      findById: vi.fn(),
      findAll: vi.fn(),
      save: vi.fn(),
      delete: vi.fn(),
      findLocationByCode: vi.fn(),
      findLocationById: vi.fn(),
      findAllLocations: vi.fn().mockResolvedValue([mockLoc]),
      saveLocation: vi.fn(),
    };

    const useCase = new ListLocationsUseCase(mockRepo);
    const result = await useCase.execute();

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue()).toHaveLength(1);
    expect(result.getValue()[0].code).toBe('A01-R01-S01-B01');
  });
});
