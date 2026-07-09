export type PermissionLevel = 'READ' | 'WRITE' | 'DELETE' | 'ADMIN';
export type PrincipalType = 'USER' | 'ROLE';

export interface FilePermissionProps {
  id: string;
  fileId: string;
  principalId: string;
  principalType: PrincipalType;
  permission: PermissionLevel;
  grantedBy: string | null;
  expiresAt: Date | null;
  createdAt: Date;
}

export class FilePermission {
  private constructor(private readonly props: FilePermissionProps) {}

  public static create(params: {
    id: string;
    fileId: string;
    principalId: string;
    principalType: PrincipalType;
    permission: PermissionLevel;
    grantedBy?: string | null;
    expiresAt?: Date | null;
  }): FilePermission {
    return new FilePermission({
      id: params.id,
      fileId: params.fileId,
      principalId: params.principalId,
      principalType: params.principalType,
      permission: params.permission,
      grantedBy: params.grantedBy ?? null,
      expiresAt: params.expiresAt ?? null,
      createdAt: new Date(),
    });
  }

  public static restore(props: FilePermissionProps): FilePermission {
    return new FilePermission(props);
  }

  public getProps(): FilePermissionProps {
    return { ...this.props };
  }

  public getId(): string {
    return this.props.id;
  }
  public getFileId(): string {
    return this.props.fileId;
  }
  public getPrincipalId(): string {
    return this.props.principalId;
  }
  public getPrincipalType(): PrincipalType {
    return this.props.principalType;
  }
  public getPermission(): PermissionLevel {
    return this.props.permission;
  }
  public getGrantedBy(): string | null {
    return this.props.grantedBy;
  }
  public getExpiresAt(): Date | null {
    return this.props.expiresAt;
  }
  public getCreatedAt(): Date {
    return this.props.createdAt;
  }

  /**
   * Returns true if this permission is currently valid (not expired).
   */
  public isActive(now: Date = new Date()): boolean {
    if (!this.props.expiresAt) return true;
    return this.props.expiresAt > now;
  }

  /**
   * Checks if this permission grants at least the requested level.
   * ADMIN > DELETE > WRITE > READ
   */
  public grants(required: PermissionLevel): boolean {
    const hierarchy: PermissionLevel[] = ['READ', 'WRITE', 'DELETE', 'ADMIN'];
    return hierarchy.indexOf(this.props.permission) >= hierarchy.indexOf(required);
  }
}
