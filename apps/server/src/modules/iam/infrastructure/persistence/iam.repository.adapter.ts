import { eq, and, sql } from 'drizzle-orm';
import {
  IIamRepository,
  IamAuditLogProps,
} from '../../domain/repositories/iam.repository.interface.js';
import { Organization } from '../../domain/entities/organization.entity.js';
import { User } from '../../domain/entities/user.entity.js';
import { Role } from '../../domain/entities/role.entity.js';
import { Permission } from '../../domain/entities/permission.entity.js';
import { UserSession } from '../../domain/entities/user-session.entity.js';
import { db } from '../../../../core/database/db.js';
import { getClient } from '../../../../core/database/transaction-context.js';
import { MeasurePerformance } from '../../../../core/http/metrics.js';
import { mapDatabaseException } from '../../../../core/database/database-exception.mapper.js';
import {
  organizations,
  users,
  userSessions,
  roles,
  permissions,
  userRoles,
  rolePermissions,
  iamAuditHistory,
} from './iam.schema.js';
import {
  IamMapper,
  UserRow,
  RoleRow,
  PermissionRow,
  OrganizationRow,
  UserSessionRow,
} from './iam.mapper.js';

export class IamRepositoryAdapter implements IIamRepository {
  // Organizations
  @MeasurePerformance()
  public async saveOrganization(org: Organization): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(organizations)
        .values({
          id: org.getId(),
          code: org.getCode(),
          legalName: org.getLegalName(),
          displayName: org.getDisplayName(),
          status: org.getStatus(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: organizations.id,
          set: {
            code: org.getCode(),
            legalName: org.getLegalName(),
            displayName: org.getDisplayName(),
            status: org.getStatus(),
            updatedAt: new Date(),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findOrganizationById(id: string): Promise<Organization | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(organizations)
        .where(and(eq(organizations.id, id), sql`${organizations.deletedAt} IS NULL`));
      if (!row) return null;
      return IamMapper.toDomainOrganization(row as OrganizationRow);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findOrganizationByCode(code: string): Promise<Organization | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(organizations)
        .where(and(eq(organizations.code, code), sql`${organizations.deletedAt} IS NULL`));
      if (!row) return null;
      return IamMapper.toDomainOrganization(row as OrganizationRow);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  // Users
  @MeasurePerformance()
  public async saveUser(user: User): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(users)
        .values({
          id: user.getId(),
          organizationId: user.getOrganizationId() || null,
          departmentId: user.getDepartmentId() || null,
          teamId: user.getTeamId() || null,
          email: user.getEmail(),
          passwordHash: user.getPasswordHash(),
          role: user.getRole(),
          status: user.getStatus(),
          isActive: user.getIsActive(),
          failedLoginAttempts: user.getFailedLoginAttempts(),
          lockoutUntil: user.getLockoutUntil() || null,
          emailVerified: user.getEmailVerified(),
          verificationToken: user.getVerificationToken() || null,
          passwordResetToken: user.getPasswordResetToken() || null,
          passwordResetExpiresAt: user.getPasswordResetExpiresAt() || null,
          mfaSecret: user.getMfaSecret() || null,
          mfaEnabled: user.getMfaEnabled(),
          mfaBackupCodes: user.getMfaBackupCodes(),
          passwordLastChanged: user.getPasswordLastChanged() || null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: users.id,
          set: {
            organizationId: user.getOrganizationId() || null,
            departmentId: user.getDepartmentId() || null,
            teamId: user.getTeamId() || null,
            email: user.getEmail(),
            passwordHash: user.getPasswordHash(),
            role: user.getRole(),
            status: user.getStatus(),
            isActive: user.getIsActive(),
            failedLoginAttempts: user.getFailedLoginAttempts(),
            lockoutUntil: user.getLockoutUntil() || null,
            emailVerified: user.getEmailVerified(),
            verificationToken: user.getVerificationToken() || null,
            passwordResetToken: user.getPasswordResetToken() || null,
            passwordResetExpiresAt: user.getPasswordResetExpiresAt() || null,
            mfaSecret: user.getMfaSecret() || null,
            mfaEnabled: user.getMfaEnabled(),
            mfaBackupCodes: user.getMfaBackupCodes(),
            passwordLastChanged: user.getPasswordLastChanged() || null,
            updatedAt: new Date(),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  private async loadRolesForUser(userId: string): Promise<Role[]> {
    const client = getClient(db);
    // Find all role ids
    const userRoleRows = await client.select().from(userRoles).where(eq(userRoles.userId, userId));
    if (userRoleRows.length === 0) return [];

    const roleIds = userRoleRows.map((ur) => ur.roleId);
    const roleRows = await client
      .select()
      .from(roles)
      .where(
        and(
          sql`${roles.id} IN (${sql.join(
            roleIds.map((id) => sql`${id}`),
            sql`, `
          )})`,
          sql`${roles.deletedAt} IS NULL`
        )
      );

    const domainRoles: Role[] = [];
    for (const r of roleRows) {
      // Load permissions
      const permJunctions = await client
        .select()
        .from(rolePermissions)
        .where(eq(rolePermissions.roleId, r.id));
      let rolePerms: Permission[] = [];
      if (permJunctions.length > 0) {
        const permIds = permJunctions.map((pj) => pj.permissionId);
        const permRows = await client
          .select()
          .from(permissions)
          .where(
            sql`${permissions.id} IN (${sql.join(
              permIds.map((id) => sql`${id}`),
              sql`, `
            )})`
          );
        rolePerms = permRows.map((p) => IamMapper.toDomainPermission(p as PermissionRow));
      }
      domainRoles.push(IamMapper.toDomainRole(r as RoleRow, rolePerms));
    }
    return domainRoles;
  }

  @MeasurePerformance()
  public async findUserById(id: string): Promise<User | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(users)
        .where(and(eq(users.id, id), sql`${users.deletedAt} IS NULL`));
      if (!row) return null;

      const userRolesList = await this.loadRolesForUser(id);
      return IamMapper.toDomainUser(row as UserRow, userRolesList);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findUserByIdWithLock(id: string): Promise<User | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(users)
        .where(and(eq(users.id, id), sql`${users.deletedAt} IS NULL`))
        .for('update');
      if (!row) return null;

      const userRolesList = await this.loadRolesForUser(id);
      return IamMapper.toDomainUser(row as UserRow, userRolesList);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findUserByEmail(email: string): Promise<User | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(users)
        .where(and(eq(users.email, email), sql`${users.deletedAt} IS NULL`));
      if (!row) return null;

      const userRolesList = await this.loadRolesForUser(row.id);
      return IamMapper.toDomainUser(row as UserRow, userRolesList);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findUserByEmailWithLock(email: string): Promise<User | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(users)
        .where(and(eq(users.email, email), sql`${users.deletedAt} IS NULL`))
        .for('update');
      if (!row) return null;

      const userRolesList = await this.loadRolesForUser(row.id);
      return IamMapper.toDomainUser(row as UserRow, userRolesList);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async listUsers(organizationId?: string): Promise<User[]> {
    try {
      const client = getClient(db);
      const cond = [sql`${users.deletedAt} IS NULL`];
      if (organizationId) {
        cond.push(eq(users.organizationId, organizationId));
      }
      const rows = await client
        .select()
        .from(users)
        .where(and(...cond));

      const domainUsers: User[] = [];
      for (const row of rows) {
        const uRoles = await this.loadRolesForUser(row.id);
        domainUsers.push(IamMapper.toDomainUser(row as UserRow, uRoles));
      }
      return domainUsers;
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async deleteUser(id: string): Promise<void> {
    try {
      const client = getClient(db);
      await client.update(users).set({ deletedAt: new Date() }).where(eq(users.id, id));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  // Roles
  @MeasurePerformance()
  public async saveRole(role: Role): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(roles)
        .values({
          id: role.getId(),
          organizationId: role.getOrganizationId() || null,
          name: role.getName(),
          description: role.getDescription() || null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: roles.id,
          set: {
            organizationId: role.getOrganizationId() || null,
            name: role.getName(),
            description: role.getDescription() || null,
            updatedAt: new Date(),
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findRoleById(id: string): Promise<Role | null> {
    try {
      const client = getClient(db);
      const [row] = await client
        .select()
        .from(roles)
        .where(and(eq(roles.id, id), sql`${roles.deletedAt} IS NULL`));
      if (!row) return null;

      // Load permissions
      const junctions = await client
        .select()
        .from(rolePermissions)
        .where(eq(rolePermissions.roleId, id));
      let permsList: Permission[] = [];
      if (junctions.length > 0) {
        const permIds = junctions.map((j) => j.permissionId);
        const permRows = await client
          .select()
          .from(permissions)
          .where(
            sql`${permissions.id} IN (${sql.join(
              permIds.map((pid) => sql`${pid}`),
              sql`, `
            )})`
          );
        permsList = permRows.map((p) => IamMapper.toDomainPermission(p as PermissionRow));
      }

      return IamMapper.toDomainRole(row as RoleRow, permsList);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findRoleByName(name: string, organizationId?: string): Promise<Role | null> {
    try {
      const client = getClient(db);
      const cond = [eq(roles.name, name), sql`${roles.deletedAt} IS NULL`];
      if (organizationId) {
        cond.push(eq(roles.organizationId, organizationId));
      } else {
        cond.push(sql`${roles.organizationId} IS NULL`);
      }

      const [row] = await client
        .select()
        .from(roles)
        .where(and(...cond));
      if (!row) return null;

      return this.findRoleById(row.id);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async listRoles(organizationId?: string): Promise<Role[]> {
    try {
      const client = getClient(db);
      const cond = [sql`${roles.deletedAt} IS NULL`];
      if (organizationId) {
        cond.push(eq(roles.organizationId, organizationId));
      }
      const rows = await client
        .select()
        .from(roles)
        .where(and(...cond));

      const domainRoles: Role[] = [];
      for (const row of rows) {
        const fullRole = await this.findRoleById(row.id);
        if (fullRole) domainRoles.push(fullRole);
      }
      return domainRoles;
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async deleteRole(id: string): Promise<void> {
    try {
      const client = getClient(db);
      await client.update(roles).set({ deletedAt: new Date() }).where(eq(roles.id, id));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  // Permissions
  @MeasurePerformance()
  public async savePermission(permission: Permission): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(permissions)
        .values({
          id: permission.getId(),
          resource: permission.getResource(),
          action: permission.getAction(),
          slug: permission.getSlug(),
          description: permission.getDescription() || null,
        })
        .onConflictDoUpdate({
          target: permissions.id,
          set: {
            resource: permission.getResource(),
            action: permission.getAction(),
            slug: permission.getSlug(),
            description: permission.getDescription() || null,
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findPermissionById(id: string): Promise<Permission | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(permissions).where(eq(permissions.id, id));
      if (!row) return null;
      return IamMapper.toDomainPermission(row as PermissionRow);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findPermissionBySlug(slug: string): Promise<Permission | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(permissions).where(eq(permissions.slug, slug));
      if (!row) return null;
      return IamMapper.toDomainPermission(row as PermissionRow);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async listPermissions(): Promise<Permission[]> {
    try {
      const client = getClient(db);
      const rows = await client.select().from(permissions);
      return rows.map((r) => IamMapper.toDomainPermission(r as PermissionRow));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async deletePermission(id: string): Promise<void> {
    try {
      const client = getClient(db);
      await client.delete(permissions).where(eq(permissions.id, id));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  // Junction Assignments
  @MeasurePerformance()
  public async assignRoleToUser(userId: string, roleId: string): Promise<void> {
    try {
      const client = getClient(db);
      await client.insert(userRoles).values({ userId, roleId }).onConflictDoNothing();
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async removeRoleFromUser(userId: string, roleId: string): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .delete(userRoles)
        .where(and(eq(userRoles.userId, userId), eq(userRoles.roleId, roleId)));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async assignPermissionToRole(roleId: string, permissionId: string): Promise<void> {
    try {
      const client = getClient(db);
      await client.insert(rolePermissions).values({ roleId, permissionId }).onConflictDoNothing();
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async revokePermissionFromRole(roleId: string, permissionId: string): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .delete(rolePermissions)
        .where(
          and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.permissionId, permissionId))
        );
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  // Sessions
  @MeasurePerformance()
  public async saveSession(session: UserSession): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .insert(userSessions)
        .values({
          id: session.getId(),
          userId: session.getUserId(),
          organizationId: session.getOrganizationId() || null,
          token: session.getToken(),
          ipAddress: session.getIpAddress() || null,
          userAgent: session.getUserAgent() || null,
          deviceName: session.getDeviceName() || null,
          lastActivity: session.getLastActivity(),
          expiresAt: session.getExpiresAt(),
          revokedAt: session.getRevokedAt() || null,
          createdAt: session.getCreatedAt(),
        })
        .onConflictDoUpdate({
          target: userSessions.id,
          set: {
            token: session.getToken(),
            ipAddress: session.getIpAddress() || null,
            userAgent: session.getUserAgent() || null,
            deviceName: session.getDeviceName() || null,
            lastActivity: session.getLastActivity(),
            expiresAt: session.getExpiresAt(),
            revokedAt: session.getRevokedAt() || null,
          },
        });
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findSessionById(id: string): Promise<UserSession | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(userSessions).where(eq(userSessions.id, id));
      if (!row) return null;
      return IamMapper.toDomainSession(row as UserSessionRow);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async findSessionByToken(token: string): Promise<UserSession | null> {
    try {
      const client = getClient(db);
      const [row] = await client.select().from(userSessions).where(eq(userSessions.token, token));
      if (!row) return null;
      return IamMapper.toDomainSession(row as UserSessionRow);
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async listSessionsByUserId(userId: string): Promise<UserSession[]> {
    try {
      const client = getClient(db);
      const rows = await client.select().from(userSessions).where(eq(userSessions.userId, userId));
      return rows.map((r) => IamMapper.toDomainSession(r as UserSessionRow));
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  @MeasurePerformance()
  public async revokeAllSessionsExcept(userId: string, currentSessionId: string): Promise<void> {
    try {
      const client = getClient(db);
      await client
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(
          and(eq(userSessions.userId, userId), sql`${userSessions.id} <> ${currentSessionId}`)
        );
    } catch (error) {
      mapDatabaseException(error);
    }
  }

  // Auditing
  @MeasurePerformance()
  public async saveAuditHistory(log: IamAuditLogProps): Promise<void> {
    try {
      const client = getClient(db);
      await client.insert(iamAuditHistory).values({
        id: log.id,
        actorId: log.actorId || null,
        organizationId: log.organizationId || null,
        actionType: log.actionType,
        targetType: log.targetType || null,
        targetId: log.targetId || null,
        beforeValue: log.beforeValue || null,
        afterValue: log.afterValue || null,
        ipAddress: log.ipAddress || null,
        userAgent: log.userAgent || null,
        requestId: log.requestId || null,
        correlationId: log.correlationId || null,
      });
    } catch (error) {
      mapDatabaseException(error);
    }
  }
}
