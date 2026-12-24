import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthUseCases } from './auth.usecases.js';
import { UserUseCases } from './user.usecases.js';
import { RbacUseCases } from './rbac.usecases.js';
import { PasswordService } from '../services/password.service.js';
import { TokenService } from '../services/token.service.js';
import { SessionService } from '../services/session.service.js';
import { AuthenticationService } from '../services/authentication.service.js';
import { AuthorizationService } from '../services/authorization.service.js';
import { IIamRepository } from '../../domain/repositories/iam.repository.interface.js';
import { User } from '../../domain/entities/user.entity.js';
import { Role } from '../../domain/entities/role.entity.js';
import { Permission } from '../../domain/entities/permission.entity.js';
import { UserSession } from '../../domain/entities/user-session.entity.js';
import { Organization } from '../../domain/entities/organization.entity.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';

describe('IAM Bounded Context Application Layer Tests', () => {
  let mockRepo: IIamRepository;
  let mockTxManager: ITransactionManager;
  let mockUuidGenerator: IUUIDGenerator;

  let passwordService: PasswordService;
  let tokenService: TokenService;
  let sessionService: SessionService;
  let authenticationService: AuthenticationService;
  let authorizationService: AuthorizationService;

  let authUseCases: AuthUseCases;
  let userUseCases: UserUseCases;
  let rbacUseCases: RbacUseCases;

  beforeEach(() => {
    // 1. Typed Mock Database Store
    interface TestDbStore {
      users: Map<string, User>;
      sessions: Map<string, UserSession>;
      roles: Map<string, Role>;
      permissions: Map<string, Permission>;
      organizations: Map<string, Organization>;
      userRoles: Array<{ userId: string; roleId: string }>;
      rolePermissions: Array<{ roleId: string; permissionId: string }>;
      audit: Array<Record<string, unknown>>;
    }

    const dbStore: TestDbStore = {
      users: new Map(),
      sessions: new Map(),
      roles: new Map(),
      permissions: new Map(),
      organizations: new Map(),
      userRoles: [],
      rolePermissions: [],
      audit: [],
    };

    mockRepo = {
      saveOrganization: vi.fn().mockImplementation(async (org) => {
        dbStore.organizations.set(org.getId(), org);
      }),
      findOrganizationById: vi.fn().mockImplementation(async (id) => {
        return dbStore.organizations.get(id) || null;
      }),
      findOrganizationByCode: vi.fn().mockImplementation(async (code) => {
        for (const org of dbStore.organizations.values()) {
          if (org.getCode() === code) return org;
        }
        return null;
      }),
      saveUser: vi.fn().mockImplementation(async (user) => {
        dbStore.users.set(user.getId(), user);
      }),
      findUserById: vi.fn().mockImplementation(async (id) => {
        const u = dbStore.users.get(id);
        if (!u) return null;
        // Populate mocked roles
        const assignedRoleIds = dbStore.userRoles
          .filter((ur) => ur.userId === id)
          .map((ur) => ur.roleId);
        const uRoles = assignedRoleIds
          .map((rId: string) => dbStore.roles.get(rId))
          .filter((r): r is Role => !!r);
        u.assignRoles(uRoles);
        return u;
      }),
      findUserByIdWithLock: vi.fn().mockImplementation(async (id) => {
        return mockRepo.findUserById(id);
      }),
      findUserByEmail: vi.fn().mockImplementation(async (email) => {
        for (const u of dbStore.users.values()) {
          if (u.getEmail() === email) {
            return mockRepo.findUserById(u.getId());
          }
        }
        return null;
      }),
      findUserByEmailWithLock: vi.fn().mockImplementation(async (email) => {
        return mockRepo.findUserByEmail(email);
      }),
      listUsers: vi.fn().mockImplementation(async (orgId) => {
        const list = Array.from(dbStore.users.values());
        return orgId ? list.filter((u) => u.getOrganizationId() === orgId) : list;
      }),
      deleteUser: vi.fn().mockImplementation(async (id) => {
        dbStore.users.delete(id);
      }),
      saveRole: vi.fn().mockImplementation(async (role) => {
        dbStore.roles.set(role.getId(), role);
      }),
      findRoleById: vi.fn().mockImplementation(async (id) => {
        const r = dbStore.roles.get(id);
        if (!r) return null;
        // Populate permissions
        const assignedPermIds = dbStore.rolePermissions
          .filter((rp) => rp.roleId === id)
          .map((rp) => rp.permissionId);
        const rPerms = assignedPermIds
          .map((pId: string) => dbStore.permissions.get(pId))
          .filter((p): p is Permission => !!p);
        r.assignPermissions(rPerms);
        return r;
      }),
      findRoleByName: vi.fn().mockImplementation(async (name, orgId) => {
        for (const r of dbStore.roles.values()) {
          if (r.getName() === name && r.getOrganizationId() === orgId) return r;
        }
        return null;
      }),
      listRoles: vi.fn().mockImplementation(async (_orgId) => {
        return Array.from(dbStore.roles.values());
      }),
      deleteRole: vi.fn().mockImplementation(async (id) => {
        dbStore.roles.delete(id);
      }),
      savePermission: vi.fn().mockImplementation(async (perm) => {
        dbStore.permissions.set(perm.getId(), perm);
      }),
      findPermissionById: vi.fn().mockImplementation(async (id) => {
        return dbStore.permissions.get(id) || null;
      }),
      findPermissionBySlug: vi.fn().mockImplementation(async (slug) => {
        for (const p of dbStore.permissions.values()) {
          if (p.getSlug() === slug) return p;
        }
        return null;
      }),
      listPermissions: vi.fn().mockImplementation(async () => {
        return Array.from(dbStore.permissions.values());
      }),
      deletePermission: vi.fn().mockImplementation(async (id) => {
        dbStore.permissions.delete(id);
      }),
      assignRoleToUser: vi.fn().mockImplementation(async (userId, roleId) => {
        dbStore.userRoles.push({ userId, roleId });
      }),
      removeRoleFromUser: vi.fn().mockImplementation(async (userId, roleId) => {
        dbStore.userRoles = dbStore.userRoles.filter(
          (ur) => !(ur.userId === userId && ur.roleId === roleId)
        );
      }),
      assignPermissionToRole: vi.fn().mockImplementation(async (roleId, permissionId) => {
        dbStore.rolePermissions.push({ roleId, permissionId });
      }),
      revokePermissionFromRole: vi.fn().mockImplementation(async (roleId, permissionId) => {
        dbStore.rolePermissions = dbStore.rolePermissions.filter(
          (rp) => !(rp.roleId === roleId && rp.permissionId === permissionId)
        );
      }),
      saveSession: vi.fn().mockImplementation(async (session) => {
        dbStore.sessions.set(session.getId(), session);
      }),
      findSessionById: vi.fn().mockImplementation(async (id) => {
        return dbStore.sessions.get(id) || null;
      }),
      findSessionByToken: vi.fn().mockImplementation(async (token) => {
        for (const s of dbStore.sessions.values()) {
          if (s.getToken() === token) return s;
        }
        return null;
      }),
      listSessionsByUserId: vi.fn().mockImplementation(async (userId) => {
        return Array.from(dbStore.sessions.values()).filter((s) => s.getUserId() === userId);
      }),
      revokeAllSessionsExcept: vi.fn().mockImplementation(async (userId, currentId) => {
        for (const s of dbStore.sessions.values()) {
          if (s.getUserId() === userId && s.getId() !== currentId) {
            s.revoke();
          }
        }
      }),
      saveAuditHistory: vi.fn().mockImplementation(async (log) => {
        dbStore.audit.push(log as unknown as Record<string, unknown>);
      }),
    };

    // 2. Mock TX manager
    mockTxManager = {
      execute: vi.fn().mockImplementation(async (callback) => callback()),
    };

    // 3. Mock UUID generator
    let counter = 0;
    mockUuidGenerator = {
      generate: vi.fn().mockImplementation(() => `uuid-${++counter}`),
    };

    // Initialize services
    passwordService = new PasswordService(8);
    tokenService = new TokenService(
      'test-secret-key-that-is-long-enough-for-hs256',
      'StockSphere',
      'StockSphereApp'
    );
    sessionService = new SessionService(mockRepo, tokenService, mockUuidGenerator, 900, 604800);
    authenticationService = new AuthenticationService(
      mockRepo,
      passwordService,
      sessionService,
      mockTxManager,
      mockUuidGenerator,
      3,
      10
    );
    authorizationService = new AuthorizationService(mockRepo);

    // Initialize Use Cases
    authUseCases = new AuthUseCases(
      mockRepo,
      passwordService,
      sessionService,
      authenticationService,
      mockTxManager,
      mockUuidGenerator
    );
    userUseCases = new UserUseCases(mockRepo, passwordService, mockTxManager, mockUuidGenerator);
    rbacUseCases = new RbacUseCases(mockRepo, mockTxManager, mockUuidGenerator);
  });

  describe('PasswordService Validation', () => {
    it('should reject passwords that are too short', () => {
      expect(() => passwordService.validateComplexity('Short1!')).toThrow();
    });

    it('should reject passwords without uppercase, lowercase, numbers, or special chars', () => {
      expect(() => passwordService.validateComplexity('easyplain')).toThrow();
      expect(() => passwordService.validateComplexity('EASYPLAIN1')).toThrow();
      expect(() => passwordService.validateComplexity('EasyPlain1')).toThrow();
    });

    it('should verify complex passwords', () => {
      const pwd = 'ValidPassword123!';
      expect(() => passwordService.validateComplexity(pwd)).not.toThrow();
      const hash = passwordService.hashPassword(pwd);
      expect(passwordService.verifyPassword(pwd, hash)).toBe(true);
    });
  });

  describe('JWT TokenService Verification', () => {
    it('should sign and verify valid payloads', () => {
      const payload = { sub: 'user-1', role: 'PICKER_PACKER' };
      const token = tokenService.generateToken(payload, 300);
      const verified = tokenService.verifyToken(token);

      expect(verified.sub).toBe('user-1');
      expect(verified.role).toBe('PICKER_PACKER');
      expect(verified.iss).toBe('StockSphere');
    });

    it('should fail verification if token is tampered', () => {
      const token = tokenService.generateToken({ sub: 'user-1' }, 300);
      const parts = token.split('.');
      const tampered = `${parts[0]}.${parts[1]}.invalidsignature`;
      expect(() => tokenService.verifyToken(tampered)).toThrow('Invalid signature.');
    });

    it('should fail verification if token expired', () => {
      const token = tokenService.generateToken({ sub: 'user-1' }, -70); // Expired 70 seconds ago (exceeds 60s clock skew)
      expect(() => tokenService.verifyToken(token)).toThrow('Token has expired.');
    });
  });

  describe('Authentication Usecases with Locking policies', () => {
    it('should login, logout, and lockout', async () => {
      const org = await userUseCases.createOrganization({
        code: 'ORG-01',
        legalName: 'Acme LLC',
        displayName: 'Acme',
      });

      const user = await userUseCases.createUser({
        organizationId: org.getId(),
        email: 'test@acme.com',
        password: 'Password123!',
        role: 'PICKER_PACKER',
      });

      // User starts as pending verification, set to ACTIVE for login
      user.updateStatus('ACTIVE');
      await mockRepo.saveUser(user);

      // Verify login success
      const loginRes = await authUseCases.login({
        email: 'test@acme.com',
        password: 'Password123!',
      });

      expect(loginRes.mfaRequired).toBe(false);
      expect(loginRes.accessToken).toBeDefined();
      expect(loginRes.refreshToken).toBeDefined();

      // Test lockout
      // Try to login with bad passwords
      for (let i = 0; i < 3; i++) {
        try {
          await authUseCases.login({
            email: 'test@acme.com',
            password: 'BadPassword!',
          });
        } catch {
          // Expected to fail to trigger lockout
        }
      }

      // 4th login attempt should fail immediately because user is locked
      await expect(
        authUseCases.login({
          email: 'test@acme.com',
          password: 'Password123!',
        })
      ).rejects.toThrow('Account is temporarily locked.');
    });
  });

  describe('Account status and lockout', () => {
    const buildUser = (status: 'ACTIVE' | 'SUSPENDED' | 'PENDING_VERIFICATION') =>
      User.create({
        id: 'user-lock',
        email: 'lock@acme.com',
        passwordHash: 'x:y',
        role: 'PICKER_PACKER',
        status,
        isActive: status === 'ACTIVE',
        failedLoginAttempts: 0,
        emailVerified: status === 'ACTIVE',
        mfaEnabled: false,
      });

    it.each(['SUSPENDED', 'PENDING_VERIFICATION'] as const)(
      'should not turn a %s account into an active one through failed logins',
      (status) => {
        const user = buildUser(status);
        for (let i = 0; i < 3; i++) user.recordFailedLogin(3, 10);
        expect(user.isLocked()).toBe(true);

        user.resetFailedLogins();
        expect(user.getStatus()).toBe(status);
      }
    );

    it('should keep an account locked by an administrator until it is reactivated', () => {
      const user = buildUser('ACTIVE');
      user.updateStatus('LOCKED');
      expect(user.isLocked()).toBe(true);

      user.updateStatus('ACTIVE');
      expect(user.isLocked()).toBe(false);
    });
  });

  describe('Security Replay Attack Prevention (Refresh Token Rotation)', () => {
    it('should revoke all user sessions if a rotated refresh token is used twice', async () => {
      const org = await userUseCases.createOrganization({
        code: 'ORG-01',
        legalName: 'Acme LLC',
        displayName: 'Acme',
      });

      const user = await userUseCases.createUser({
        organizationId: org.getId(),
        email: 'security@acme.com',
        password: 'Password123!',
        role: 'PICKER_PACKER',
      });
      user.updateStatus('ACTIVE');
      await mockRepo.saveUser(user);

      // Login to get tokens
      const credentials = await authUseCases.login({
        email: 'security@acme.com',
        password: 'Password123!',
      });

      const rt = credentials.refreshToken!;

      // 1. First rotation (Success)
      const rotated1 = await authUseCases.refreshToken({ refreshToken: rt });
      expect(rotated1.accessToken).toBeDefined();

      // 2. Replay attack: Rotate again with the SAME initial token
      await expect(authUseCases.refreshToken({ refreshToken: rt })).rejects.toThrow(
        'Security Alert: Refresh token has already been rotated. Revoking all sessions.'
      );

      // 3. Confirm all sessions are now revoked
      const sessions = await sessionService.listSessions(user.getId());
      expect(sessions.every((s) => s.isRevoked())).toBe(true);
    });
  });

  describe('Fine-Grained RBAC Authorization Checks', () => {
    it('should evaluate permissions and prevent privilege escalations', async () => {
      const org = await userUseCases.createOrganization({
        code: 'ORG-01',
        legalName: 'Acme LLC',
        displayName: 'Acme',
      });

      const user = await userUseCases.createUser({
        organizationId: org.getId(),
        email: 'picker@acme.com',
        password: 'Password123!',
        role: 'PICKER_PACKER',
      });
      user.updateStatus('ACTIVE');
      await mockRepo.saveUser(user);

      const role = await rbacUseCases.createRole({
        organizationId: org.getId(),
        name: 'PickerRole',
        description: 'Role for pickers',
      });

      const perm = await rbacUseCases.createPermission({
        resource: 'Inventory',
        action: 'Read',
        description: 'View stock levels',
      });

      // 1. Check permission before assignment (Forbidden)
      let hasAccess = await authorizationService.hasPermission(user.getId(), 'inventory.read');
      expect(hasAccess).toBe(false);

      // 2. Assign permission to role
      await rbacUseCases.assignPermissionToRole(role.getId(), perm.getId());

      // 3. Assign role to user
      await rbacUseCases.assignRoleToUser(user.getId(), role.getId());

      // 4. Verify permission is now allowed
      hasAccess = await authorizationService.hasPermission(user.getId(), 'inventory.read');
      expect(hasAccess).toBe(true);

      // 5. Verify other actions are forbidden
      hasAccess = await authorizationService.hasPermission(user.getId(), 'inventory.write');
      expect(hasAccess).toBe(false);
    });
  });
});
