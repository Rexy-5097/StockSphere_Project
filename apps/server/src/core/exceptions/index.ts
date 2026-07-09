export class StockSphereException extends Error {
  constructor(
    message: string,
    public override readonly cause?: Error
  ) {
    super(message);
    this.name = 'StockSphereException';
  }
}

export class InfrastructureException extends StockSphereException {
  constructor(message: string, cause?: Error) {
    super(message, cause);
    this.name = 'InfrastructureException';
  }
}

export class DatabaseConnectionException extends InfrastructureException {
  constructor(message = 'Database connection failed.', cause?: Error) {
    super(message, cause);
    this.name = 'DatabaseConnectionException';
  }
}

export class DatabaseQueryException extends InfrastructureException {
  constructor(message = 'Database query failed.', cause?: Error) {
    super(message, cause);
    this.name = 'DatabaseQueryException';
  }
}

export class RedisConnectionException extends InfrastructureException {
  constructor(message = 'Redis connection failed.', cause?: Error) {
    super(message, cause);
    this.name = 'RedisConnectionException';
  }
}

export class StorageException extends InfrastructureException {
  constructor(message = 'Storage service failed.', cause?: Error) {
    super(message, cause);
    this.name = 'StorageException';
  }
}

export class TimeoutException extends InfrastructureException {
  constructor(message = 'Operation timed out.', cause?: Error) {
    super(message, cause);
    this.name = 'TimeoutException';
  }
}

export class SerializationException extends InfrastructureException {
  constructor(message = 'Serialization or deserialization failed.', cause?: Error) {
    super(message, cause);
    this.name = 'SerializationException';
  }
}

export class MigrationException extends InfrastructureException {
  constructor(message = 'Database migration failed.', cause?: Error) {
    super(message, cause);
    this.name = 'MigrationException';
  }
}

export class ExternalServiceException extends InfrastructureException {
  constructor(message = 'External service integration failed.', cause?: Error) {
    super(message, cause);
    this.name = 'ExternalServiceException';
  }
}
