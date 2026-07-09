export type TemperatureZoneType = 'AMBIENT' | 'CHILLED' | 'FROZEN';

export class TemperatureZone {
  private constructor(private readonly value: TemperatureZoneType) {}

  public static from(value: string): TemperatureZone {
    const formatted = value.toUpperCase();
    if (formatted !== 'AMBIENT' && formatted !== 'CHILLED' && formatted !== 'FROZEN') {
      throw new Error(`Invalid temperature zone: ${value}. Must be AMBIENT, CHILLED, or FROZEN.`);
    }
    return new TemperatureZone(formatted as TemperatureZoneType);
  }

  public getValue(): TemperatureZoneType {
    return this.value;
  }

  public equals(other: TemperatureZone): boolean {
    return this.value === other.getValue();
  }
}
