import { describe, it, expect, vi } from 'vitest';
import { CreateWarehouseUseCase } from './create-warehouse.usecase.js';
import { CreateWarehouseInputDTO } from '../dtos/create-warehouse.dto.js';
import { IWarehouseRepository } from '../../domain/repositories/warehouse.repository.interface.js';
import { MockUUIDGenerator } from '../../../../core/application/mocks.js';

describe('CreateWarehouseUseCase Unit Tests', () => {
  it('should create warehouse successfully', async () => {
    const mockRepo: IWarehouseRepository = {
      findById: vi.fn(),
      findAll: vi.fn(),
      save: vi.fn().mockResolvedValue(undefined),
      delete: vi.fn(),
      findLocationByCode: vi.fn(),
      findLocationById: vi.fn(),
      findAllLocations: vi.fn(),
      saveLocation: vi.fn(),
    };

    const uuidGen = new MockUUIDGenerator('wh');
    const useCase = new CreateWarehouseUseCase(mockRepo, uuidGen);

    const input: CreateWarehouseInputDTO = {
      name: 'Hub Delta',
      address: '200 East Lane',
    };

    const result = await useCase.execute(input);

    expect(result.isSuccess()).toBe(true);
    expect(result.getValue().name).toBe('Hub Delta');
    expect(result.getValue().id).toBe('wh-1');
    expect(mockRepo.save).toHaveBeenCalledOnce();
  });

  it('should return validation error for empty warehouse name', async () => {
    const mockRepo: IWarehouseRepository = {
      findById: vi.fn(),
      findAll: vi.fn(),
      save: vi.fn(),
      delete: vi.fn(),
      findLocationByCode: vi.fn(),
      findLocationById: vi.fn(),
      findAllLocations: vi.fn(),
      saveLocation: vi.fn(),
    };

    const useCase = new CreateWarehouseUseCase(mockRepo, new MockUUIDGenerator());
    const result = await useCase.execute({ name: ' ' });

    expect(result.isFailure()).toBe(true);
    expect(result.getType()).toBe('VALIDATION');
    expect(result.getError().message).toContain('name is required');
  });
});
