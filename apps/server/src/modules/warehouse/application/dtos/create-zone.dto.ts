export interface CreateZoneInputDTO {
  warehouseId: string;
  name: string;
  temperatureZone: string; // AMBIENT, CHILLED, FROZEN
}

export interface CreateZoneOutputDTO {
  id: string;
  warehouseId: string;
  name: string;
  temperatureZone: string;
}
