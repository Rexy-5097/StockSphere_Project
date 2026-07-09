import { Location } from './location.entity.js';
import { TemperatureZone } from '../value-objects/temperature-zone.js';

export interface ZoneProps {
  id: string;
  warehouseId: string;
  name: string;
  temperatureZone: TemperatureZone;
  locations?: Location[];
}

export class Zone {
  private readonly locationsMap: Map<string, Location>;

  private constructor(private readonly props: ZoneProps) {
    if (!props.name || props.name.trim() === '') {
      throw new Error('Zone name cannot be empty.');
    }
    this.locationsMap = new Map();
    if (props.locations) {
      for (const loc of props.locations) {
        this.locationsMap.set(loc.getId(), loc);
      }
    }
  }

  public static create(props: ZoneProps): Zone {
    return new Zone(props);
  }

  public getId(): string {
    return this.props.id;
  }

  public getWarehouseId(): string {
    return this.props.warehouseId;
  }

  public getName(): string {
    return this.props.name;
  }

  public getTemperatureZone(): TemperatureZone {
    return this.props.temperatureZone;
  }

  public getLocations(): Location[] {
    return Array.from(this.locationsMap.values());
  }

  public addLocation(location: Location): void {
    if (location.getZoneId() !== this.getId()) {
      throw new Error('Target location belongs to a different zone.');
    }
    this.locationsMap.set(location.getId(), location);
  }
}
