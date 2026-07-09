export interface CreateLocationInputDTO {
  zoneId: string;
  code: string;
  maxVolume: number;
  maxWeight: number;
}

export interface CreateLocationOutputDTO {
  id: string;
  zoneId: string;
  code: string;
  maxVolume: number;
  maxWeight: number;
}
