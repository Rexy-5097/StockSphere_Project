import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { DrizzleTransactionManager } from '../../../../core/database/drizzle-transaction.manager.js';
import { UUIDGenerator } from '../../../../core/application/uuid-generator.js';
import { IamRepositoryAdapter } from '../../infrastructure/persistence/iam.repository.adapter.js';
import { PasswordService } from '../../application/services/password.service.js';
import { TokenService } from '../../application/services/token.service.js';
import { SessionService } from '../../application/services/session.service.js';
import { AuthenticationService } from '../../application/services/authentication.service.js';
import { AuthorizationService } from '../../application/services/authorization.service.js';
import { AuthUseCases } from '../../application/usecases/auth.usecases.js';
import { UserUseCases } from '../../application/usecases/user.usecases.js';
import { RbacUseCases } from '../../application/usecases/rbac.usecases.js';
import { envConfig } from '../../../../core/config/env.config.js';
import { authenticate, requirePermission } from '../../../../core/http/auth.middleware.js';
import { ForbiddenException, NotFoundException } from '../../../../core/exceptions/index.js';

const ADMIN_ROLE = 'WMS_ADMIN';
// Role given to everyone who signs up. Higher roles are granted by an administrator.
const SELF_SERVICE_ROLE = 'PICKER_PACKER';

// Configuration
const IAM_MAX_FAILED_LOGINS = Number(process.env.IAM_MAX_FAILED_LOGINS) || 5;
const IAM_LOCKOUT_DURATION = Number(process.env.IAM_LOCKOUT_DURATION) || 15;
const JWT_ACCESS_TTL = Number(process.env.JWT_ACCESS_TTL_SECONDS) || 900;
const JWT_REFRESH_TTL = Number(process.env.JWT_REFRESH_TTL_SECONDS) || 604800;

// Initialize core components
const repo = new IamRepositoryAdapter();
const txManager = new DrizzleTransactionManager();
const uuidGenerator = new UUIDGenerator();
const passwordService = new PasswordService();
const tokenService = new TokenService(envConfig.JWT_ACCESS_SECRET, 'StockSphere', 'StockSphereApp');
const sessionService = new SessionService(
  repo,
  tokenService,
  uuidGenerator,
  JWT_ACCESS_TTL,
  JWT_REFRESH_TTL
);
const authenticationService = new AuthenticationService(
  repo,
  passwordService,
  sessionService,
  txManager,
  uuidGenerator,
  IAM_MAX_FAILED_LOGINS,
  IAM_LOCKOUT_DURATION
);
const authorizationService = new AuthorizationService(repo);

// Instantiate Use Cases
const authUseCases = new AuthUseCases(
  repo,
  passwordService,
  sessionService,
  authenticationService,
  txManager,
  uuidGenerator
);
const userUseCases = new UserUseCases(repo, passwordService, txManager, uuidGenerator);
const rbacUseCases = new RbacUseCases(repo, txManager, uuidGenerator);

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

/** Users who can manage accounts must not be able to promote anyone (or themselves) to admin. */
function assertCanGrantRole(actor: { role: string }, role?: string) {
  if (role === ADMIN_ROLE && actor.role !== ADMIN_ROLE) {
    throw new ForbiddenException('Only an administrator can grant the administrator role.');
  }
}

/**
 * Email verification and password reset tokens belong in the user's inbox. They are only
 * returned by the API when EXPOSE_AUTH_TOKENS is set for local development and tests.
 */
function devOnlyToken(token?: string) {
  return envConfig.EXPOSE_AUTH_TOKENS ? token : undefined;
}

/**
 * IAM Routes Definition
 */
export async function iamRoutes(fastify: FastifyInstance) {
  // Public Organization Registration
  fastify.post('/auth/organizations', async (request) => {
    const schema = z.object({
      code: z.string().min(2).max(50),
      legalName: z.string().min(2),
      displayName: z.string().min(2),
    });

    const parsed = schema.parse(request.body);
    const org = await userUseCases.createOrganization(parsed);
    return { data: org };
  });

  // Public User Registration
  fastify.post('/auth/register', async (request) => {
    const schema = z.object({
      organizationId: z.string().uuid().optional(),
      email: z.string().email(),
      password: z.string().min(8),
    });

    const parsed = schema.parse(request.body);
    const user = await userUseCases.createUser({ ...parsed, role: SELF_SERVICE_ROLE });
    return {
      data: {
        id: user.getId(),
        email: user.getEmail(),
        role: user.getRole(),
        status: user.getStatus(),
        verificationToken: devOnlyToken(user.getVerificationToken()),
      },
    };
  });

  // Public Login
  fastify.post('/auth/login', async (request) => {
    const schema = z.object({
      email: z.string().email(),
      password: z.string(),
      mfaToken: z.string().optional(),
      deviceName: z.string().optional(),
    });

    const parsed = schema.parse(request.body);
    const ip = request.ip;
    const ua = request.headers['user-agent'] || '';
    const req = request as unknown as AuthenticatedRequest;

    const result = await authUseCases.login(
      {
        email: parsed.email,
        password: parsed.password,
        mfaToken: parsed.mfaToken,
        deviceName: parsed.deviceName,
        ipAddress: ip,
        userAgent: ua,
      },
      {
        requestId: req.requestId,
        correlationId: req.correlationId,
      }
    );

    return { data: result };
  });

  // Logout
  fastify.post('/auth/logout', { preHandler: authenticate }, async (request) => {
    const req = request as unknown as AuthenticatedRequest;
    const user = req.user!;
    const sessions = await sessionService.listSessions(user.userId);
    const active = sessions.find((s) => s.isValid());
    if (active) {
      await authUseCases.logout(active.getId(), {
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] || '',
        requestId: req.requestId,
        correlationId: req.correlationId,
      });
    }
    return { data: { success: true } };
  });

  // Token Rotation
  fastify.post('/auth/refresh', async (request) => {
    const schema = z.object({
      refreshToken: z.string(),
    });

    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const result = await authUseCases.refreshToken(
      {
        refreshToken: parsed.refreshToken,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] || '',
      },
      {
        requestId: req.requestId,
        correlationId: req.correlationId,
      }
    );

    return { data: result };
  });

  // Verify Email
  fastify.post('/auth/verify-email', async (request) => {
    const schema = z.object({
      token: z.string(),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    await authUseCases.verifyEmail(parsed.token, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || '',
      requestId: req.requestId,
      correlationId: req.correlationId,
    });
    return { data: { success: true } };
  });

  // Resend Verification Email
  fastify.post('/auth/resend-verification', { preHandler: authenticate }, async (request) => {
    const req = request as unknown as AuthenticatedRequest;
    const user = req.user!;
    const result = await authUseCases.resendVerification(user.userId, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || '',
      requestId: req.requestId,
      correlationId: req.correlationId,
    });
    return { data: { success: true, token: devOnlyToken(result.token) } };
  });

  // Password Change
  fastify.post('/auth/password/change', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      oldPassword: z.string(),
      newPassword: z.string().min(8),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const user = req.user!;

    await authUseCases.changePassword(user.userId, parsed, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || '',
      requestId: req.requestId,
      correlationId: req.correlationId,
    });
    return { data: { success: true } };
  });

  // Password Reset Request
  fastify.post('/auth/password/reset-request', async (request) => {
    const schema = z.object({
      email: z.string().email(),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const result = await authUseCases.requestPasswordReset(parsed.email, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || '',
      requestId: req.requestId,
      correlationId: req.correlationId,
    });
    return { data: { success: true, token: devOnlyToken(result.resetToken) } };
  });

  // Password Reset Complete
  fastify.post('/auth/password/reset', async (request) => {
    const schema = z.object({
      token: z.string(),
      newPassword: z.string().min(8),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    await authUseCases.resetPassword(parsed, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || '',
      requestId: req.requestId,
      correlationId: req.correlationId,
    });
    return { data: { success: true } };
  });

  // Enable MFA (TOTP Setup)
  fastify.post('/auth/mfa/enable', { preHandler: authenticate }, async (request) => {
    const req = request as unknown as AuthenticatedRequest;
    const user = req.user!;
    const result = await authUseCases.enableMfa(user.userId, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || '',
      requestId: req.requestId,
      correlationId: req.correlationId,
    });
    return { data: result };
  });

  // Disable MFA
  fastify.post('/auth/mfa/disable', { preHandler: authenticate }, async (request) => {
    const req = request as unknown as AuthenticatedRequest;
    const user = req.user!;
    await authUseCases.disableMfa(user.userId, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'] || '',
      requestId: req.requestId,
      correlationId: req.correlationId,
    });
    return { data: { success: true } };
  });

  // Admin Unlock User
  fastify.post(
    '/auth/unlock',
    { preHandler: requirePermission('admin.users') },
    async (request) => {
      const schema = z.object({
        userId: z.string().uuid(),
      });
      const parsed = schema.parse(request.body);
      const req = request as unknown as AuthenticatedRequest;
      const actor = req.user!;

      await authUseCases.unlockUser(parsed.userId, {
        actorId: actor.userId,
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'] || '',
        requestId: req.requestId,
        correlationId: req.correlationId,
      });
      return { data: { success: true } };
    }
  );

  // Sessions Management
  fastify.get('/sessions', { preHandler: authenticate }, async (request) => {
    const req = request as unknown as AuthenticatedRequest;
    const user = req.user!;
    const list = await sessionService.listSessions(user.userId);
    return {
      data: list.map((s) => ({
        id: s.getId(),
        ipAddress: s.getIpAddress(),
        userAgent: s.getUserAgent(),
        deviceName: s.getDeviceName(),
        lastActivity: s.getLastActivity(),
        expiresAt: s.getExpiresAt(),
        isRevoked: s.isRevoked(),
      })),
    };
  });

  fastify.delete('/sessions/:id', { preHandler: authenticate }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const parsed = paramsSchema.parse(request.params);
    const req = request as unknown as AuthenticatedRequest;
    const session = await sessionService.getSession(parsed.id);
    if (!session || session.getUserId() !== req.user!.userId) {
      throw new NotFoundException('Session not found.');
    }
    await sessionService.revokeSession(parsed.id);
    return { data: { success: true } };
  });

  fastify.delete('/sessions', { preHandler: authenticate }, async (request) => {
    const req = request as unknown as AuthenticatedRequest;
    const user = req.user!;
    const sessions = await sessionService.listSessions(user.userId);
    const active = sessions.find((s) => s.isValid());
    if (active) {
      await sessionService.revokeAllOtherSessions(user.userId, active.getId());
    }
    return { data: { success: true } };
  });

  // Profile
  fastify.get('/me', { preHandler: authenticate }, async (request) => {
    const req = request as unknown as AuthenticatedRequest;
    const userClaims = req.user!;
    const user = await userUseCases.getUser(userClaims.userId);
    const perms = await authorizationService.getPermissionsForUser(userClaims.userId);
    return {
      data: {
        id: user.getId(),
        organizationId: user.getOrganizationId(),
        departmentId: user.getDepartmentId(),
        teamId: user.getTeamId(),
        email: user.getEmail(),
        role: user.getRole(),
        status: user.getStatus(),
        emailVerified: user.getEmailVerified(),
        mfaEnabled: user.getMfaEnabled(),
        permissions: perms,
      },
    };
  });

  fastify.patch('/me', { preHandler: authenticate }, async (request) => {
    const schema = z.object({
      departmentId: z.string().uuid().optional(),
      teamId: z.string().uuid().optional(),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const userClaims = req.user!;

    const user = await userUseCases.updateUser(userClaims.userId, parsed);
    return {
      data: {
        id: user.getId(),
        email: user.getEmail(),
        departmentId: user.getDepartmentId(),
        teamId: user.getTeamId(),
      },
    };
  });

  // Users Management (Admin CRUD)
  fastify.get('/users', { preHandler: requirePermission('users.read') }, async (request) => {
    const req = request as unknown as AuthenticatedRequest;
    const userClaims = req.user!;
    const list = await userUseCases.listUsers(userClaims.orgId);
    return {
      data: list.map((u) => ({
        id: u.getId(),
        email: u.getEmail(),
        role: u.getRole(),
        status: u.getStatus(),
      })),
    };
  });

  fastify.post('/users', { preHandler: requirePermission('users.write') }, async (request) => {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(8),
      role: z.string(),
      departmentId: z.string().uuid().optional(),
      teamId: z.string().uuid().optional(),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const userClaims = req.user!;
    assertCanGrantRole(userClaims, parsed.role);

    const user = await userUseCases.createUser({
      ...parsed,
      organizationId: userClaims.orgId,
    });
    return { data: { id: user.getId(), email: user.getEmail() } };
  });

  fastify.get('/users/:id', { preHandler: requirePermission('users.read') }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const parsed = paramsSchema.parse(request.params);
    const user = await userUseCases.getUser(parsed.id);
    return {
      data: {
        id: user.getId(),
        email: user.getEmail(),
        role: user.getRole(),
        status: user.getStatus(),
      },
    };
  });

  fastify.patch('/users/:id', { preHandler: requirePermission('users.write') }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const parsedParams = paramsSchema.parse(request.params);

    const schema = z.object({
      role: z.string().optional(),
      status: z
        .enum([
          'INVITED',
          'PENDING_VERIFICATION',
          'ACTIVE',
          'SUSPENDED',
          'LOCKED',
          'DISABLED',
          'DELETED',
        ])
        .optional(),
      departmentId: z.string().uuid().optional(),
      teamId: z.string().uuid().optional(),
    });
    const parsedBody = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    assertCanGrantRole(req.user!, parsedBody.role);

    const user = await userUseCases.updateUser(parsedParams.id, parsedBody);
    return { data: { id: user.getId(), status: user.getStatus(), role: user.getRole() } };
  });

  fastify.delete(
    '/users/:id',
    { preHandler: requirePermission('users.write') },
    async (request) => {
      const paramsSchema = z.object({ id: z.string().uuid() });
      const parsed = paramsSchema.parse(request.params);
      await userUseCases.deleteUser(parsed.id);
      return { data: { success: true } };
    }
  );

  // Assign Role to User
  fastify.post(
    '/users/:userId/roles/:roleId',
    { preHandler: requirePermission('users.write') },
    async (request) => {
      const paramsSchema = z.object({
        userId: z.string().uuid(),
        roleId: z.string().uuid(),
      });
      const parsed = paramsSchema.parse(request.params);
      await rbacUseCases.assignRoleToUser(parsed.userId, parsed.roleId);
      return { data: { success: true } };
    }
  );

  // Remove Role from User
  fastify.delete(
    '/users/:userId/roles/:roleId',
    { preHandler: requirePermission('users.write') },
    async (request) => {
      const paramsSchema = z.object({
        userId: z.string().uuid(),
        roleId: z.string().uuid(),
      });
      const parsed = paramsSchema.parse(request.params);
      await rbacUseCases.removeRoleFromUser(parsed.userId, parsed.roleId);
      return { data: { success: true } };
    }
  );

  // Roles CRUD
  fastify.get('/roles', { preHandler: requirePermission('roles.read') }, async (request) => {
    const req = request as unknown as AuthenticatedRequest;
    const userClaims = req.user!;
    const list = await rbacUseCases.listRoles(userClaims.orgId);
    return {
      data: list.map((r) => ({
        id: r.getId(),
        name: r.getName(),
        description: r.getDescription(),
      })),
    };
  });

  fastify.post('/roles', { preHandler: requirePermission('roles.write') }, async (request) => {
    const schema = z.object({
      name: z.string().min(2),
      description: z.string().optional(),
    });
    const parsed = schema.parse(request.body);
    const req = request as unknown as AuthenticatedRequest;
    const userClaims = req.user!;

    const role = await rbacUseCases.createRole({
      ...parsed,
      organizationId: userClaims.orgId,
    });
    return { data: { id: role.getId(), name: role.getName() } };
  });

  fastify.get('/roles/:id', { preHandler: requirePermission('roles.read') }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const parsed = paramsSchema.parse(request.params);
    const role = await rbacUseCases.getRole(parsed.id);
    return {
      data: {
        id: role.getId(),
        name: role.getName(),
        description: role.getDescription(),
        permissions: role.getPermissions().map((p) => p.getSlug()),
      },
    };
  });

  fastify.patch('/roles/:id', { preHandler: requirePermission('roles.write') }, async (request) => {
    const paramsSchema = z.object({ id: z.string().uuid() });
    const parsedParams = paramsSchema.parse(request.params);

    const schema = z.object({
      name: z.string().min(2).optional(),
      description: z.string().optional(),
    });
    const parsedBody = schema.parse(request.body);

    const role = await rbacUseCases.updateRole(parsedParams.id, parsedBody);
    return { data: { id: role.getId(), name: role.getName() } };
  });

  fastify.delete(
    '/roles/:id',
    { preHandler: requirePermission('roles.write') },
    async (request) => {
      const paramsSchema = z.object({ id: z.string().uuid() });
      const parsed = paramsSchema.parse(request.params);
      await rbacUseCases.deleteRole(parsed.id);
      return { data: { success: true } };
    }
  );

  // Assign Permission to Role
  fastify.post(
    '/roles/:roleId/permissions/:permissionId',
    { preHandler: requirePermission('roles.write') },
    async (request) => {
      const paramsSchema = z.object({
        roleId: z.string().uuid(),
        permissionId: z.string().uuid(),
      });
      const parsed = paramsSchema.parse(request.params);
      await rbacUseCases.assignPermissionToRole(parsed.roleId, parsed.permissionId);
      return { data: { success: true } };
    }
  );

  // Revoke Permission from Role
  fastify.delete(
    '/roles/:roleId/permissions/:permissionId',
    { preHandler: requirePermission('roles.write') },
    async (request) => {
      const paramsSchema = z.object({
        roleId: z.string().uuid(),
        permissionId: z.string().uuid(),
      });
      const parsed = paramsSchema.parse(request.params);
      await rbacUseCases.revokePermissionFromRole(parsed.roleId, parsed.permissionId);
      return { data: { success: true } };
    }
  );

  // Permissions List
  fastify.get('/permissions', { preHandler: requirePermission('permissions.read') }, async () => {
    const list = await rbacUseCases.listPermissions();
    return {
      data: list.map((p) => ({
        id: p.getId(),
        slug: p.getSlug(),
        description: p.getDescription(),
      })),
    };
  });

  fastify.post(
    '/permissions',
    { preHandler: requirePermission('permissions.write') },
    async (request) => {
      const schema = z.object({
        resource: z.string(),
        action: z.string(),
        description: z.string().optional(),
      });
      const parsed = schema.parse(request.body);
      const permission = await rbacUseCases.createPermission(parsed);
      return { data: { id: permission.getId(), slug: permission.getSlug() } };
    }
  );
}
