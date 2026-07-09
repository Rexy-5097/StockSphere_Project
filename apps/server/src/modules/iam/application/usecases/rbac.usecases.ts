import { IIamRepository } from '../../domain/repositories/iam.repository.interface.js';
import { Role } from '../../domain/entities/role.entity.js';
import { Permission } from '../../domain/entities/permission.entity.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';

export class RbacUseCases {
  constructor(
    private readonly repo: IIamRepository,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  // Roles
  public async createRole(params: {
    organizationId?: string;
    name: string;
    description?: string;
  }): Promise<Role> {
    return this.txManager.execute(async () => {
      const existing = await this.repo.findRoleByName(params.name, params.organizationId);
      if (existing) {
        throw new Error(`Role: ${params.name} already exists.`);
      }

      const role = Role.create({
        id: this.uuidGenerator.generate(),
        organizationId: params.organizationId,
        name: params.name,
        description: params.description,
      });

      await this.repo.saveRole(role);
      return role;
    });
  }

  public async getRole(id: string): Promise<Role> {
    const role = await this.repo.findRoleById(id);
    if (!role) {
      throw new Error(`Role with ID: ${id} not found.`);
    }
    return role;
  }

  public async listRoles(organizationId?: string): Promise<Role[]> {
    return this.repo.listRoles(organizationId);
  }

  public async updateRole(
    id: string,
    params: { name?: string; description?: string }
  ): Promise<Role> {
    return this.txManager.execute(async () => {
      const role = await this.repo.findRoleById(id);
      if (!role) {
        throw new Error(`Role with ID: ${id} not found.`);
      }
      role.updateDetails(params.name, params.description);
      await this.repo.saveRole(role);
      return role;
    });
  }

  public async deleteRole(id: string): Promise<void> {
    await this.repo.deleteRole(id);
  }

  // Permissions
  public async createPermission(params: {
    resource: string;
    action: string;
    description?: string;
  }): Promise<Permission> {
    return this.txManager.execute(async () => {
      const slug = `${params.resource.toLowerCase().trim()}.${params.action.toLowerCase().trim()}`;
      const existing = await this.repo.findPermissionBySlug(slug);
      if (existing) {
        throw new Error(`Permission with slug: ${slug} already exists.`);
      }

      const permission = Permission.create({
        id: this.uuidGenerator.generate(),
        resource: params.resource,
        action: params.action,
        description: params.description,
      });

      await this.repo.savePermission(permission);
      return permission;
    });
  }

  public async listPermissions(): Promise<Permission[]> {
    return this.repo.listPermissions();
  }

  // User Roles Assignments
  public async assignRoleToUser(userId: string, roleId: string): Promise<void> {
    await this.txManager.execute(async () => {
      const user = await this.repo.findUserById(userId);
      if (!user) throw new Error('User not found.');
      const role = await this.repo.findRoleById(roleId);
      if (!role) throw new Error('Role not found.');

      await this.repo.assignRoleToUser(userId, roleId);
    });
  }

  public async removeRoleFromUser(userId: string, roleId: string): Promise<void> {
    await this.txManager.execute(async () => {
      const user = await this.repo.findUserById(userId);
      if (!user) throw new Error('User not found.');
      await this.repo.removeRoleFromUser(userId, roleId);
    });
  }

  // Role Permissions Assignments
  public async assignPermissionToRole(roleId: string, permissionId: string): Promise<void> {
    await this.txManager.execute(async () => {
      const role = await this.repo.findRoleById(roleId);
      if (!role) throw new Error('Role not found.');
      const permission = await this.repo.findPermissionById(permissionId);
      if (!permission) throw new Error('Permission not found.');

      await this.repo.assignPermissionToRole(roleId, permissionId);
    });
  }

  public async revokePermissionFromRole(roleId: string, permissionId: string): Promise<void> {
    await this.txManager.execute(async () => {
      const role = await this.repo.findRoleById(roleId);
      if (!role) throw new Error('Role not found.');
      await this.repo.revokePermissionFromRole(roleId, permissionId);
    });
  }
}
