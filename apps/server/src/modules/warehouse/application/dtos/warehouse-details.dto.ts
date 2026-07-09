export interface LocationDTO {
  id: string;
  zoneId: string;
  code: string;
  maxVolume: number;
  maxWeight: number;
}

export interface ZoneDTO {
  id: string;
  warehouseId: string;
  name: string;
  temperatureZone: string;
  locations: LocationDTO[];
}

export interface WarehouseDetailsDTO {
  id: string;
  name: string;
  address?: string;
  zones: ZoneDTO[];
}
