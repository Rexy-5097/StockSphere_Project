import { FastifyReply, FastifyRequest } from 'fastify';
import { requestContextStorage } from './middleware.js';
import { envConfig } from '../config/env.config.js';
import { TokenService } from '../../modules/iam/application/services/token.service.js';
import { AuthorizationService } from '../../modules/iam/application/services/authorization.service.js';
import { IamRepositoryAdapter } from '../../modules/iam/infrastructure/persistence/iam.repository.adapter.js';

// Setup shared instances for verification
// Using the validated envConfig directly ensures no hardcoded fallback keys are accepted
const tokenService = new TokenService(envConfig.JWT_ACCESS_SECRET, 'StockSphere', 'StockSphereApp');
const repo = new IamRepositoryAdapter();
const authorizationService = new AuthorizationService(repo);

export interface AuthenticatedRequest extends FastifyRequest {
  user?: {
    userId: string;
    role: string;
    email: string;
    orgId?: string;
  };
  requestId?: string;
  correlationId?: string;
}

/**
 * Shared Authentication Middleware
 */
export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  // Authentication bypass is permitted ONLY for automated test executions.
  // Production and development environments MUST always enforce token verification.
  if (process.env.NODE_ENV === 'test') {
    const req = request as unknown as AuthenticatedRequest;
    req.user = {
      userId: 'user-test-id',
      role: 'WMS_ADMIN',
      email: 'test@stocksphere.com',
      orgId: 'org-test-id',
    };

    const context = {
      requestId: req.requestId || 'test-req-id',
      correlationId: req.correlationId || 'test-corr-id',
      userId: 'user-test-id',
      userRole: 'WMS_ADMIN',
      userEmail: 'test@stocksphere.com',
    };
    requestContextStorage.enterWith(context);
    return;
  }

  const authHeader = request.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return reply.status(401).send({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Missing or invalid authorization header.',
    });
  }

  const token = authHeader.substring(7);
  try {
    const decoded = tokenService.verifyToken(token);
    if (decoded.type !== 'access') {
      return reply.status(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Invalid access token type.',
      });
    }

    const req = request as unknown as AuthenticatedRequest;
    req.user = {
      userId: decoded.sub as string,
      role: decoded.role as string,
      email: decoded.email as string,
      orgId: decoded.orgId as string | undefined,
    };

    // Propagate context
    const context = {
      requestId: req.requestId || '',
      correlationId: req.correlationId || '',
      userId: decoded.sub as string,
      userRole: decoded.role as string,
      userEmail: decoded.email as string,
    };
    requestContextStorage.enterWith(context);
  } catch (err) {
    return reply.status(401).send({
      statusCode: 401,
      error: 'Unauthorized',
      message: (err as Error).message,
    });
  }
}

/**
 * Shared Authorization Middleware
 */
export function requirePermission(permissionSlug: string) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    await authenticate(request, reply);
    if (reply.sent) return;

    const req = request as unknown as AuthenticatedRequest;
    const user = req.user!;
    const hasPerm = await authorizationService.hasPermission(user.userId, permissionSlug);
    if (!hasPerm) {
      return reply.status(403).send({
        statusCode: 403,
        error: 'Forbidden',
        message: `Insufficient permissions. Required: ${permissionSlug}`,
      });
    }
  };
}
