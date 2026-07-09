import { Organization } from '../../domain/entities/organization.entity.js';
import { User } from '../../domain/entities/user.entity.js';
import { Role } from '../../domain/entities/role.entity.js';
import { Permission } from '../../domain/entities/permission.entity.js';
import { UserSession } from '../../domain/entities/user-session.entity.js';

export interface OrganizationRow {
  id: string;
  code: string;
  legalName: string;
  displayName: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserRow {
  id: string;
  organizationId: string | null;
  departmentId: string | null;
  teamId: string | null;
  email: string;
  passwordHash: string;
  role: string;
  status: string;
  isActive: boolean;
  failedLoginAttempts: number;
  lockoutUntil: Date | null;
  emailVerified: boolean;
  verificationToken: string | null;
  passwordResetToken: string | null;
  passwordResetExpiresAt: Date | null;
  mfaSecret: string | null;
  mfaEnabled: boolean;
  mfaBackupCodes: unknown;
  passwordLastChanged: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserSessionRow {
  id: string;
  userId: string;
  organizationId: string | null;
  token: string;
  ipAddress: string | null;
  userAgent: string | null;
  deviceName: string | null;
  lastActivity: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface RoleRow {
  id: string;
  organizationId: string | null;
  name: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PermissionRow {
  id: string;
  resource: string;
  action: string;
  slug: string;
  description: string | null;
  createdAt: Date;
}

export class IamMapper {
  public static toDomainOrganization(row: OrganizationRow): Organization {
    return Organization.create({
      id: row.id,
      code: row.code,
      legalName: row.legalName,
      displayName: row.displayName,
      status: row.status as 'ACTIVE' | 'SUSPENDED' | 'DELETED',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  public static toDomainPermission(row: PermissionRow): Permission {
    return Permission.createWithSlug({
      id: row.id,
      resource: row.resource,
      action: row.action,
      slug: row.slug,
      description: row.description || undefined,
      createdAt: row.createdAt,
    });
  }

  public static toDomainRole(row: RoleRow, permissions?: Permission[]): Role {
    return Role.create({
      id: row.id,
      organizationId: row.organizationId || undefined,
      name: row.name,
      description: row.description || undefined,
      permissions: permissions || [],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  public static toDomainUser(row: UserRow, roles?: Role[]): User {
    return User.create({
      id: row.id,
      organizationId: row.organizationId || undefined,
      departmentId: row.departmentId || undefined,
      teamId: row.teamId || undefined,
      email: row.email,
      passwordHash: row.passwordHash,
      role: row.role,
      status: row.status as
        | 'INVITED'
        | 'PENDING_VERIFICATION'
        | 'ACTIVE'
        | 'SUSPENDED'
        | 'LOCKED'
        | 'DISABLED'
        | 'DELETED',
      isActive: row.isActive,
      failedLoginAttempts: row.failedLoginAttempts,
      lockoutUntil: row.lockoutUntil || undefined,
      emailVerified: row.emailVerified,
      verificationToken: row.verificationToken || undefined,
      passwordResetToken: row.passwordResetToken || undefined,
      passwordResetExpiresAt: row.passwordResetExpiresAt || undefined,
      mfaSecret: row.mfaSecret || undefined,
      mfaEnabled: row.mfaEnabled,
      mfaBackupCodes: Array.isArray(row.mfaBackupCodes) ? (row.mfaBackupCodes as string[]) : [],
      passwordLastChanged: row.passwordLastChanged || undefined,
      roles: roles || [],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  public static toDomainSession(row: UserSessionRow): UserSession {
    return UserSession.create({
      id: row.id,
      userId: row.userId,
      organizationId: row.organizationId || undefined,
      token: row.token,
      ipAddress: row.ipAddress || undefined,
      userAgent: row.userAgent || undefined,
      deviceName: row.deviceName || undefined,
      lastActivity: row.lastActivity,
      expiresAt: row.expiresAt,
      revokedAt: row.revokedAt || undefined,
      createdAt: row.createdAt,
    });
  }
}
