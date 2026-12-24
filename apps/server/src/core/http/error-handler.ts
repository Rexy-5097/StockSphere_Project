import { FastifyError, FastifyRequest, FastifyReply } from 'fastify';
import { ZodError } from 'zod';
import { requestContextStorage } from './middleware.js';
import { ApiResponse } from './response.js';
import { envConfig } from '../config/env.config.js';
import {
  ApplicationException,
  InfrastructureException,
  DatabaseConnectionException,
  DatabaseQueryException,
  RedisConnectionException,
  StorageException,
  TimeoutException,
  SerializationException,
  MigrationException,
  ExternalServiceException,
} from '../exceptions/index.js';

interface FastifyValidationError {
  instancePath: string;
  keyword: string;
  message?: string;
  params?: Record<string, unknown>;
}

export function globalErrorHandler(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply
) {
  const context = requestContextStorage.getStore();
  const reqObj = request as unknown as Record<string, unknown>;

  const requestId = (context?.requestId || reqObj.requestId || 'unknown') as string;
  const correlationId = (context?.correlationId || reqObj.correlationId || 'unknown') as string;
  const duration = reqObj.duration ? Number(reqObj.duration) : undefined;

  const meta = {
    requestId,
    correlationId,
    timestamp: new Date().toISOString(),
    environment: envConfig.NODE_ENV,
    ...(duration !== undefined ? { durationMs: duration } : {}),
  };

  // Log full stack trace server-side with metadata
  request.log.error(
    {
      err: error,
      requestId,
      correlationId,
      environment: meta.environment,
    },
    'Unhandled application exception caught by global handler.'
  );

  // 1. AJV Validation Errors (Fastify-native)
  if (error.validation) {
    const details = error.validation.map((v) => {
      const errDetail = v as unknown as FastifyValidationError;
      return {
        path: errDetail.instancePath || (errDetail.params?.missingProperty as string) || '',
        message: errDetail.message || 'Validation failed',
      };
    });
    return reply
      .status(400)
      .send(ApiResponse.error('VALIDATION_ERROR', 'Input validation failed.', meta, details));
  }

  // 1b. Zod Validation Errors (schemas parsed inside route handlers)
  if (error instanceof ZodError) {
    const details = error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    return reply
      .status(400)
      .send(ApiResponse.error('VALIDATION_ERROR', 'Input validation failed.', meta, details));
  }

  // 1c. Request-level failures (bad credentials, not found, conflicts, ...)
  if (error instanceof ApplicationException) {
    return reply.status(error.statusCode).send(ApiResponse.error(error.code, error.message, meta));
  }

  // 2. Custom Domain Exceptions (Business/Domain rule violations)
  if (
    error.name === 'WarehouseDomainException' ||
    error.name === 'InventoryDomainException' ||
    error.name === 'ProductDomainException' ||
    error.name === 'PurchaseDomainException'
  ) {
    const errObj = error as unknown as Record<string, unknown>;
    const code = (errObj.code as string) || 'DOMAIN_RULE_VIOLATION';
    return reply.status(400).send(ApiResponse.error(code, error.message, meta));
  }

  // 3. Typed Infrastructure Exceptions
  if (error instanceof InfrastructureException) {
    let statusCode = 500;
    let errorCode = 'INTERNAL_SERVER_ERROR';

    if (error instanceof DatabaseConnectionException) {
      statusCode = 503;
      errorCode = 'DATABASE_CONNECTION_ERROR';
    } else if (error instanceof DatabaseQueryException) {
      statusCode = 500;
      errorCode = 'DATABASE_QUERY_ERROR';
    } else if (error instanceof RedisConnectionException) {
      statusCode = 503;
      errorCode = 'REDIS_CONNECTION_ERROR';
    } else if (error instanceof StorageException) {
      statusCode = 503;
      errorCode = 'STORAGE_ERROR';
    } else if (error instanceof TimeoutException) {
      statusCode = 504;
      errorCode = 'TIMEOUT_ERROR';
    } else if (error instanceof SerializationException) {
      statusCode = 500;
      errorCode = 'SERIALIZATION_ERROR';
    } else if (error instanceof MigrationException) {
      statusCode = 500;
      errorCode = 'MIGRATION_ERROR';
    } else if (error instanceof ExternalServiceException) {
      statusCode = 500;
      errorCode = 'EXTERNAL_SERVICE_ERROR';
    }

    return reply
      .status(statusCode)
      .send(
        ApiResponse.error(
          errorCode,
          envConfig.NODE_ENV === 'development'
            ? error.message
            : 'A system infrastructure error occurred.',
          meta
        )
      );
  }

  // 4. General unhandled exception fallback (500)
  const isDev = envConfig.NODE_ENV === 'development';
  return reply
    .status(500)
    .send(
      ApiResponse.error(
        'INTERNAL_SERVER_ERROR',
        isDev ? error.message : 'An unexpected server error occurred.',
        meta
      )
    );
}
