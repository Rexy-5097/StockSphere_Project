import { IIamRepository } from '../../domain/repositories/iam.repository.interface.js';

export class AuthorizationService {
  constructor(private readonly repo: IIamRepository) {}

  public async hasPermission(userId: string, permissionSlug: string): Promise<boolean> {
    const user = await this.repo.findUserById(userId);
    if (!user || user.getStatus() !== 'ACTIVE') {
      return false;
    }

    // WMS_ADMIN gets super-user access to everything
    if (user.getRole() === 'WMS_ADMIN') {
      return true;
    }

    // Load roles and permissions assigned to user
    const roles = user.getRoles();
    for (const role of roles) {
      // Find role in repository to populate permissions
      const fullRole = await this.repo.findRoleById(role.getId());
      if (fullRole) {
        const hasPerm = fullRole
          .getPermissions()
          .some((p) => p.getSlug() === permissionSlug || p.getSlug() === '*.*');
        if (hasPerm) {
          return true;
        }
      }
    }

    return false;
  }

  public async getPermissionsForUser(userId: string): Promise<string[]> {
    const user = await this.repo.findUserById(userId);
    if (!user || user.getStatus() !== 'ACTIVE') {
      return [];
    }

    if (user.getRole() === 'WMS_ADMIN') {
      return ['*.*'];
    }

    const permissionSlugs: Set<string> = new Set();
    const roles = user.getRoles();
    for (const role of roles) {
      const fullRole = await this.repo.findRoleById(role.getId());
      if (fullRole) {
        fullRole.getPermissions().forEach((p) => permissionSlugs.add(p.getSlug()));
      }
    }

    return Array.from(permissionSlugs);
  }
}
