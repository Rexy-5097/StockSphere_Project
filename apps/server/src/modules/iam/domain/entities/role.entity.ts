import { Permission } from './permission.entity.js';

export interface RoleProps {
  id: string;
  organizationId?: string; // Global role if undefined
  name: string;
  description?: string;
  permissions?: Permission[];
  createdAt?: Date;
  updatedAt?: Date;
}

export class Role {
  private constructor(private readonly props: RoleProps) {
    this.validate();
  }

  public static create(props: RoleProps): Role {
    return new Role({
      ...props,
      permissions: props.permissions || [],
      createdAt: props.createdAt || new Date(),
      updatedAt: props.updatedAt || new Date(),
    });
  }

  private validate(): void {
    if (!this.props.name || this.props.name.trim().length === 0) {
      throw new Error('Role name cannot be empty.');
    }
  }

  public getId(): string {
    return this.props.id;
  }

  public getOrganizationId(): string | undefined {
    return this.props.organizationId;
  }

  public getName(): string {
    return this.props.name;
  }

  public getDescription(): string | undefined {
    return this.props.description;
  }

  public getPermissions(): Permission[] {
    return this.props.permissions || [];
  }

  public getCreatedAt(): Date {
    return this.props.createdAt!;
  }

  public getUpdatedAt(): Date {
    return this.props.updatedAt!;
  }

  public assignPermissions(permissions: Permission[]): void {
    this.props.permissions = permissions;
    this.props.updatedAt = new Date();
  }

  public addPermission(permission: Permission): void {
    if (!this.props.permissions) {
      this.props.permissions = [];
    }
    const exists = this.props.permissions.some((p) => p.getId() === permission.getId());
    if (!exists) {
      this.props.permissions.push(permission);
      this.props.updatedAt = new Date();
    }
  }

  public removePermission(permissionId: string): void {
    if (this.props.permissions) {
      const initialLength = this.props.permissions.length;
      this.props.permissions = this.props.permissions.filter((p) => p.getId() !== permissionId);
      if (this.props.permissions.length !== initialLength) {
        this.props.updatedAt = new Date();
      }
    }
  }

  public updateDetails(name?: string, description?: string): void {
    if (name) this.props.name = name;
    if (description) this.props.description = description;
    this.validate();
    this.props.updatedAt = new Date();
  }
}
