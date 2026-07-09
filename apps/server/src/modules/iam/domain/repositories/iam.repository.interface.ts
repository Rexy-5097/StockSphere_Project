import { Organization } from '../entities/organization.entity.js';
import { User } from '../entities/user.entity.js';
import { Role } from '../entities/role.entity.js';
import { Permission } from '../entities/permission.entity.js';
import { UserSession } from '../entities/user-session.entity.js';

export interface IamAuditLogProps {
  id: string;
  actorId?: string;
  organizationId?: string;
  actionType: string;
  targetType?: string;
  targetId?: string;
  beforeValue?: Record<string, unknown>;
  afterValue?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
  correlationId?: string;
}

export interface IIamRepository {
  // Organizations
  saveOrganization(org: Organization): Promise<void>;
  findOrganizationById(id: string): Promise<Organization | null>;
  findOrganizationByCode(code: string): Promise<Organization | null>;

  // Users
  saveUser(user: User): Promise<void>;
  findUserById(id: string): Promise<User | null>;
  findUserByIdWithLock(id: string): Promise<User | null>;
  findUserByEmail(email: string): Promise<User | null>;
  findUserByEmailWithLock(email: string): Promise<User | null>;
  listUsers(organizationId?: string): Promise<User[]>;
  deleteUser(id: string): Promise<void>;

  // Roles
  saveRole(role: Role): Promise<void>;
  findRoleById(id: string): Promise<Role | null>;
  findRoleByName(name: string, organizationId?: string): Promise<Role | null>;
  listRoles(organizationId?: string): Promise<Role[]>;
  deleteRole(id: string): Promise<void>;

  // Permissions
  savePermission(permission: Permission): Promise<void>;
  findPermissionById(id: string): Promise<Permission | null>;
  findPermissionBySlug(slug: string): Promise<Permission | null>;
  listPermissions(): Promise<Permission[]>;
  deletePermission(id: string): Promise<void>;

  // Junction Assignments
  assignRoleToUser(userId: string, roleId: string): Promise<void>;
  removeRoleFromUser(userId: string, roleId: string): Promise<void>;
  assignPermissionToRole(roleId: string, permissionId: string): Promise<void>;
  revokePermissionFromRole(roleId: string, permissionId: string): Promise<void>;

  // Sessions
  saveSession(session: UserSession): Promise<void>;
  findSessionById(id: string): Promise<UserSession | null>;
  findSessionByToken(token: string): Promise<UserSession | null>;
  listSessionsByUserId(userId: string): Promise<UserSession[]>;
  revokeAllSessionsExcept(userId: string, currentSessionId: string): Promise<void>;

  // Auditing
  saveAuditHistory(log: IamAuditLogProps): Promise<void>;
}
