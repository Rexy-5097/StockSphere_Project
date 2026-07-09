import { Warehouse } from '../entities/warehouse.entity.js';
import { Location } from '../entities/location.entity.js';

export interface IWarehouseRepository {
  findById(id: string): Promise<Warehouse | null>;
  findAll(): Promise<Warehouse[]>;
  save(warehouse: Warehouse): Promise<void>;
  delete(id: string): Promise<void>;
  findLocationByCode(code: string): Promise<Location | null>;
  findLocationById(id: string): Promise<Location | null>;
  findAllLocations(): Promise<Location[]>;
  saveLocation(location: Location): Promise<void>;
}
