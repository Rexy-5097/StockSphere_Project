import { Warehouse } from '../../domain/entities/warehouse.entity.js';
import { Zone } from '../../domain/entities/zone.entity.js';
import { Location } from '../../domain/entities/location.entity.js';
import { TemperatureZone } from '../../domain/value-objects/temperature-zone.js';

export class WarehouseMapper {
  public static toDomainLocation(dbLocation: {
    id: string;
    zoneId: string;
    code: string;
    maxVolume: string | number;
    maxWeight: string | number;
  }): Location {
    return Location.create({
      id: dbLocation.id,
      zoneId: dbLocation.zoneId,
      code: dbLocation.code,
      maxVolume: Number(dbLocation.maxVolume),
      maxWeight: Number(dbLocation.maxWeight),
    });
  }

  public static toDomainZone(
    dbZone: {
      id: string;
      warehouseId: string;
      name: string;
      temperatureZone: string;
    },
    locations: Location[] = []
  ): Zone {
    const zone = Zone.create({
      id: dbZone.id,
      warehouseId: dbZone.warehouseId,
      name: dbZone.name,
      temperatureZone: TemperatureZone.from(dbZone.temperatureZone),
    });

    for (const loc of locations) {
      zone.addLocation(loc);
    }

    return zone;
  }

  public static toDomainWarehouse(
    dbWarehouse: {
      id: string;
      name: string;
      address?: string | null;
    },
    zones: Zone[] = []
  ): Warehouse {
    return Warehouse.create({
      id: dbWarehouse.id,
      name: dbWarehouse.name,
      address: dbWarehouse.address || undefined,
      zones,
    });
  }
}
