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

/**
 * Errors caused by the request itself. Unlike infrastructure exceptions, their
 * message is safe to return to the client with the given HTTP status.
 */
export class ApplicationException extends StockSphereException {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string
  ) {
    super(message);
    this.name = 'ApplicationException';
  }
}

export class AuthenticationException extends ApplicationException {
  constructor(message = 'Invalid credentials.') {
    super(message, 401, 'AUTHENTICATION_FAILED');
    this.name = 'AuthenticationException';
  }
}

/** A refresh token was presented again after it had already been rotated. */
export class RefreshTokenReuseException extends AuthenticationException {
  constructor(public readonly userId: string) {
    super('Security Alert: Refresh token has already been rotated. Revoking all sessions.');
    this.name = 'RefreshTokenReuseException';
  }
}

export class ForbiddenException extends ApplicationException {
  constructor(message = 'Forbidden.') {
    super(message, 403, 'FORBIDDEN');
    this.name = 'ForbiddenException';
  }
}

export class NotFoundException extends ApplicationException {
  constructor(message = 'Resource not found.') {
    super(message, 404, 'NOT_FOUND');
    this.name = 'NotFoundException';
  }
}

export class ConflictException extends ApplicationException {
  constructor(message = 'Resource already exists.') {
    super(message, 409, 'CONFLICT');
    this.name = 'ConflictException';
  }
}

export class InvalidRequestException extends ApplicationException {
  constructor(message = 'Invalid request.') {
    super(message, 400, 'INVALID_REQUEST');
    this.name = 'InvalidRequestException';
  }
}
