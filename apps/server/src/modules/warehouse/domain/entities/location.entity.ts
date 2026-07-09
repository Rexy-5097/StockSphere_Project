import { InvalidLocationCoordinatesException } from '../exceptions/warehouse-domain.exception.js';

export interface LocationProps {
  id: string;
  zoneId: string;
  code: string;
  maxVolume: number;
  maxWeight: number;
}

export class Location {
  private constructor(private readonly props: LocationProps) {
    this.validateCode(props.code);
    if (props.maxVolume <= 0 || props.maxWeight <= 0) {
      throw new Error('Capacity values must be greater than zero.');
    }
  }

  public static create(props: LocationProps): Location {
    return new Location(props);
  }

  private validateCode(code: string): void {
    // Regex for Aisle-Rack-Shelf-Bin syntax validation: e.g. A01-R02-S03-B04 or C01-R01-S01-B01
    const regex = /^[A-Z][0-9]{2}-[R][0-9]{2}-[S][0-9]{2}-[B][0-9]{2}$/i;
    if (!regex.test(code)) {
      throw new InvalidLocationCoordinatesException();
    }
  }

  public getId(): string {
    return this.props.id;
  }

  public getZoneId(): string {
    return this.props.zoneId;
  }

  public getCode(): string {
    return this.props.code;
  }

  public getMaxVolume(): number {
    return this.props.maxVolume;
  }

  public getMaxWeight(): number {
    return this.props.maxWeight;
  }

  /**
   * Asserts whether a given volumetric/weight profile can fit in this location.
   */
  public hasVolumeCapacity(requiredVolume: number): boolean {
    return requiredVolume <= this.props.maxVolume;
  }

  public hasWeightCapacity(requiredWeight: number): boolean {
    return requiredWeight <= this.props.maxWeight;
  }
}
