import { Zone } from './zone.entity.js';

export interface WarehouseProps {
  id: string;
  name: string;
  address?: string;
  zones?: Zone[];
}

export class Warehouse {
  private readonly zonesMap: Map<string, Zone>;

  private constructor(private readonly props: WarehouseProps) {
    if (!props.name || props.name.trim() === '') {
      throw new Error('Warehouse name cannot be empty.');
    }
    this.zonesMap = new Map();
    if (props.zones) {
      for (const zone of props.zones) {
        this.zonesMap.set(zone.getId(), zone);
      }
    }
  }

  public static create(props: WarehouseProps): Warehouse {
    return new Warehouse(props);
  }

  public getId(): string {
    return this.props.id;
  }

  public getName(): string {
    return this.props.name;
  }

  public getAddress(): string | undefined {
    return this.props.address;
  }

  public getZones(): Zone[] {
    return Array.from(this.zonesMap.values());
  }

  public addZone(zone: Zone): void {
    if (zone.getWarehouseId() !== this.getId()) {
      throw new Error('Target zone belongs to a different warehouse.');
    }
    this.zonesMap.set(zone.getId(), zone);
  }

  public updateName(name: string): void {
    if (!name || name.trim() === '') {
      throw new Error('Warehouse name cannot be empty.');
    }
    this.props.name = name;
  }

  public updateAddress(address?: string): void {
    this.props.address = address;
  }
}
