import { eq, inArray } from 'drizzle-orm';
import { IWarehouseRepository } from '../../domain/repositories/warehouse.repository.interface.js';
import { Warehouse } from '../../domain/entities/warehouse.entity.js';
import { Location } from '../../domain/entities/location.entity.js';
import { db } from '../../../../core/database/db.js';
import { getClient } from '../../../../core/database/transaction-context.js';
import { warehouses, zones, locations } from './warehouse.schema.js';
import { WarehouseMapper } from './warehouse.mapper.js';
import { mapDatabaseException } from '../../../../core/database/database-exception.mapper.js';

export class WarehouseRepositoryAdapter implements IWarehouseRepository {
  public async findById(id: string): Promise<Warehouse | null> {
    try {
      const client = getClient(db);

      // 1. Fetch warehouse record
      const [dbWh] = await client.select().from(warehouses).where(eq(warehouses.id, id));
      if (!dbWh) return null;

      // 2. Fetch associated zones
      const dbZones = await client.select().from(zones).where(eq(zones.warehouseId, id));

      // 3. Fetch associated locations
      const domainZones = [];
      if (dbZones.length > 0) {
        const zoneIds = dbZones.map((z) => z.id);
        const dbLocations = await client
          .select()
          .from(locations)
          .where(inArray(locations.zoneId, zoneIds));

        // Construct domain Location entities
        const locMap = new Map<string, Location[]>();
        for (const dbLoc of dbLocations) {
          const domLoc = WarehouseMapper.toDomainLocation(dbLoc);
          if (!locMap.has(dbLoc.zoneId)) {
            locMap.set(dbLoc.zoneId, []);
          }
          locMap.get(dbLoc.zoneId)!.push(domLoc);
        }

        // Construct domain Zone entities
        for (const dbZ of dbZones) {
          const domZone = WarehouseMapper.toDomainZone(dbZ, locMap.get(dbZ.id) || []);
          domainZones.push(domZone);
        }
      }

      return WarehouseMapper.toDomainWarehouse(dbWh, domainZones);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  public async findAll(): Promise<Warehouse[]> {
    try {
      const client = getClient(db);
      const dbWhs = await client.select().from(warehouses);

      const domainWarehouses = [];
      for (const dbWh of dbWhs) {
        domainWarehouses.push(WarehouseMapper.toDomainWarehouse(dbWh, []));
      }
      return domainWarehouses;
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  public async save(warehouse: Warehouse): Promise<void> {
    try {
      const client = getClient(db);

      // 1. Upsert warehouse row
      await client
        .insert(warehouses)
        .values({
          id: warehouse.getId(),
          name: warehouse.getName(),
          address: warehouse.getAddress() || null,
        })
        .onConflictDoUpdate({
          target: warehouses.id,
          set: {
            name: warehouse.getName(),
            address: warehouse.getAddress() || null,
          },
        });

      // 2. Sync associated zones and nested locations
      const domainZones = warehouse.getZones();
      if (domainZones.length > 0) {
        for (const zone of domainZones) {
          await client
            .insert(zones)
            .values({
              id: zone.getId(),
              warehouseId: warehouse.getId(),
              name: zone.getName(),
              temperatureZone: zone.getTemperatureZone().getValue(),
            })
            .onConflictDoUpdate({
              target: zones.id,
              set: {
                name: zone.getName(),
                temperatureZone: zone.getTemperatureZone().getValue(),
              },
            });

          const domainLocs = zone.getLocations();
          for (const loc of domainLocs) {
            await client
              .insert(locations)
              .values({
                id: loc.getId(),
                zoneId: zone.getId(),
                code: loc.getCode(),
                maxVolume: String(loc.getMaxVolume()),
                maxWeight: String(loc.getMaxWeight()),
              })
              .onConflictDoUpdate({
                target: locations.id,
                set: {
                  code: loc.getCode(),
                  maxVolume: String(loc.getMaxVolume()),
                  maxWeight: String(loc.getMaxWeight()),
                },
              });
          }
        }
      }
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  public async delete(id: string): Promise<void> {
    try {
      const client = getClient(db);
      await client.delete(warehouses).where(eq(warehouses.id, id));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  public async findLocationByCode(code: string): Promise<Location | null> {
    try {
      const client = getClient(db);
      const [dbLoc] = await client.select().from(locations).where(eq(locations.code, code));
      if (!dbLoc) return null;
      return WarehouseMapper.toDomainLocation(dbLoc);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  public async findLocationById(id: string): Promise<Location | null> {
    try {
      const client = getClient(db);
      const [dbLoc] = await client.select().from(locations).where(eq(locations.id, id));
      if (!dbLoc) return null;
      return WarehouseMapper.toDomainLocation(dbLoc);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  public async findAllLocations(): Promise<Location[]> {
    try {
      const client = getClient(db);
      const dbLocs = await client.select().from(locations);
      return dbLocs.map((dbLoc) => WarehouseMapper.toDomainLocation(dbLoc));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  public async saveLocation(location: Location): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(locations)
        .values({
          id: location.getId(),
          zoneId: location.getZoneId(),
          code: location.getCode(),
          maxVolume: String(location.getMaxVolume()),
          maxWeight: String(location.getMaxWeight()),
        })
        .onConflictDoUpdate({
          target: locations.id,
          set: {
            zoneId: location.getZoneId(),
            code: location.getCode(),
            maxVolume: String(location.getMaxVolume()),
            maxWeight: String(location.getMaxWeight()),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }
}
