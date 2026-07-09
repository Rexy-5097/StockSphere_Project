export interface UserSessionProps {
  id: string;
  userId: string;
  organizationId?: string;
  token: string; // Refresh token
  ipAddress?: string;
  userAgent?: string;
  deviceName?: string;
  lastActivity: Date;
  expiresAt: Date;
  revokedAt?: Date;
  createdAt?: Date;
}

export class UserSession {
  private constructor(private readonly props: UserSessionProps) {
    this.validate();
  }

  public static create(props: UserSessionProps): UserSession {
    return new UserSession({
      ...props,
      createdAt: props.createdAt || new Date(),
    });
  }

  private validate(): void {
    if (!this.props.userId) {
      throw new Error('User session must belong to a user.');
    }
    if (!this.props.token) {
      throw new Error('User session must have a token.');
    }
  }

  public getId(): string {
    return this.props.id;
  }

  public getUserId(): string {
    return this.props.userId;
  }

  public getOrganizationId(): string | undefined {
    return this.props.organizationId;
  }

  public getToken(): string {
    return this.props.token;
  }

  public getIpAddress(): string | undefined {
    return this.props.ipAddress;
  }

  public getUserAgent(): string | undefined {
    return this.props.userAgent;
  }

  public getDeviceName(): string | undefined {
    return this.props.deviceName;
  }

  public getLastActivity(): Date {
    return this.props.lastActivity;
  }

  public getExpiresAt(): Date {
    return this.props.expiresAt;
  }

  public getRevokedAt(): Date | undefined {
    return this.props.revokedAt;
  }

  public getCreatedAt(): Date {
    return this.props.createdAt!;
  }

  public isExpired(): boolean {
    return new Date() > this.props.expiresAt;
  }

  public isRevoked(): boolean {
    return !!this.props.revokedAt;
  }

  public isValid(): boolean {
    return !this.isExpired() && !this.isRevoked();
  }

  public revoke(): void {
    if (!this.props.revokedAt) {
      this.props.revokedAt = new Date();
    }
  }

  public touch(): void {
    if (this.isValid()) {
      this.props.lastActivity = new Date();
    }
  }
}
