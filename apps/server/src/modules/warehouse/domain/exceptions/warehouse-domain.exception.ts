export class WarehouseDomainException extends Error {
  constructor(
    public code: string,
    message: string
  ) {
    super(message);
    this.name = 'WarehouseDomainException';
  }
}

export class InvalidLocationCoordinatesException extends WarehouseDomainException {
  constructor(message = 'Provided coordinates do not match Aisle-Rack-Shelf-Bin syntax rules.') {
    super('INVALID_LOCATION_COORDINATES', message);
  }
}

export class LocationCapacityExceededException extends WarehouseDomainException {
  constructor(
    message = 'The target location cannot accommodate the requested volume or weight footprint.'
  ) {
    super('LOCATION_CAPACITY_EXCEEDED', message);
  }
}
