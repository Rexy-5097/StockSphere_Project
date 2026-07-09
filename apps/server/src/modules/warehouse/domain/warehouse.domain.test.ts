import { describe, it, expect } from 'vitest';
import { Location } from './entities/location.entity.js';
import { Zone } from './entities/zone.entity.js';
import { Warehouse } from './entities/warehouse.entity.js';
import { TemperatureZone } from './value-objects/temperature-zone.js';
import { InvalidLocationCoordinatesException } from './exceptions/warehouse-domain.exception.js';

describe('Warehouse Context Domain Invariants', () => {
  describe('Location Entity', () => {
    it('should initialize successfully with correct coordinates code', () => {
      const loc = Location.create({
        id: 'loc-001',
        zoneId: 'zone-001',
        code: 'A01-R02-S03-B04',
        maxVolume: 100,
        maxWeight: 500,
      });

      expect(loc.getId()).toBe('loc-001');
      expect(loc.getCode()).toBe('A01-R02-S03-B04');
      expect(loc.getMaxVolume()).toBe(100);
      expect(loc.getMaxWeight()).toBe(500);
    });

    it('should throw an exception for invalid coordinates syntax', () => {
      expect(() => {
        Location.create({
          id: 'loc-002',
          zoneId: 'zone-001',
          code: 'INVALID-CODE-STR',
          maxVolume: 100,
          maxWeight: 500,
        });
      }).toThrow(InvalidLocationCoordinatesException);
    });

    it('should evaluate volume and weight capacity boundaries', () => {
      const loc = Location.create({
        id: 'loc-003',
        zoneId: 'zone-001',
        code: 'B01-R01-S01-B01',
        maxVolume: 10.5,
        maxWeight: 100,
      });

      expect(loc.hasVolumeCapacity(5)).toBe(true);
      expect(loc.hasVolumeCapacity(11)).toBe(false);
      expect(loc.hasWeightCapacity(90)).toBe(true);
      expect(loc.hasWeightCapacity(105)).toBe(false);
    });
  });

  describe('Zone Entity', () => {
    it('should organize matching locations list and store TemperatureZone value object', () => {
      const tempZone = TemperatureZone.from('CHILLED');
      const zone = Zone.create({
        id: 'zone-001',
        warehouseId: 'wh-001',
        name: 'Cold Storage Room 1',
        temperatureZone: tempZone,
      });

      const loc1 = Location.create({
        id: 'loc-001',
        zoneId: 'zone-001',
        code: 'C01-R01-S01-B01',
        maxVolume: 50,
        maxWeight: 200,
      });

      zone.addLocation(loc1);

      expect(zone.getTemperatureZone().getValue()).toBe('CHILLED');
      expect(zone.getLocations()).toHaveLength(1);
      expect(zone.getLocations()[0].getId()).toBe('loc-001');
    });

    it('should assert error when adding location configured with different zone identifier', () => {
      const zone = Zone.create({
        id: 'zone-001',
        warehouseId: 'wh-001',
        name: 'Dry Storage',
        temperatureZone: TemperatureZone.from('AMBIENT'),
      });

      const loc = Location.create({
        id: 'loc-002',
        zoneId: 'zone-different-id',
        code: 'A01-R01-S01-B01',
        maxVolume: 50,
        maxWeight: 200,
      });

      expect(() => zone.addLocation(loc)).toThrow('Target location belongs to a different zone.');
    });
  });

  describe('Warehouse Aggregate Root', () => {
    it('should aggregate zones successfully', () => {
      const wh = Warehouse.create({
        id: 'wh-001',
        name: 'Central Hub',
        address: '100 Parkway Drive',
      });

      const zone = Zone.create({
        id: 'zone-001',
        warehouseId: 'wh-001',
        name: 'Dry Area',
        temperatureZone: TemperatureZone.from('AMBIENT'),
      });

      wh.addZone(zone);

      expect(wh.getZones()).toHaveLength(1);
      expect(wh.getZones()[0].getId()).toBe('zone-001');
    });
  });
});
