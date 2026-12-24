import { InvalidRequestException } from '../../../../core/exceptions/index.js';
import { Role } from './role.entity.js';

export interface UserProps {
  id: string;
  organizationId?: string;
  departmentId?: string;
  teamId?: string;
  email: string;
  passwordHash: string;
  role: string; // e.g. PICKER_PACKER, WMS_ADMIN
  status:
    'INVITED' | 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'LOCKED' | 'DISABLED' | 'DELETED';
  isActive: boolean; // compatibility
  failedLoginAttempts: number;
  lockoutUntil?: Date;
  emailVerified: boolean;
  verificationToken?: string;
  passwordResetToken?: string;
  passwordResetExpiresAt?: Date;
  mfaSecret?: string;
  mfaEnabled: boolean;
  mfaBackupCodes?: string[]; // stored as hashed backup codes
  passwordLastChanged?: Date;
  roles?: Role[]; // loaded dynamic roles
  createdAt?: Date;
  updatedAt?: Date;
}

export class User {
  private constructor(private readonly props: UserProps) {
    this.validate();
  }

  public static create(props: UserProps): User {
    return new User({
      ...props,
      roles: props.roles || [],
      createdAt: props.createdAt || new Date(),
      updatedAt: props.updatedAt || new Date(),
    });
  }

  private validate(): void {
    if (!this.props.email || this.props.email.trim().length === 0) {
      throw new Error('User email cannot be empty.');
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(this.props.email)) {
      throw new Error(`Invalid email format: ${this.props.email}`);
    }
    if (!this.props.passwordHash) {
      throw new Error('User password hash cannot be empty.');
    }
  }

  public getId(): string {
    return this.props.id;
  }

  public getOrganizationId(): string | undefined {
    return this.props.organizationId;
  }

  public getDepartmentId(): string | undefined {
    return this.props.departmentId;
  }

  public getTeamId(): string | undefined {
    return this.props.teamId;
  }

  public getEmail(): string {
    return this.props.email;
  }

  public getPasswordHash(): string {
    return this.props.passwordHash;
  }

  public getRole(): string {
    return this.props.role;
  }

  public getStatus():
    | 'INVITED'
    | 'PENDING_VERIFICATION'
    | 'ACTIVE'
    | 'SUSPENDED'
    | 'LOCKED'
    | 'DISABLED'
    | 'DELETED' {
    return this.props.status;
  }

  public getIsActive(): boolean {
    return this.props.isActive;
  }

  public getFailedLoginAttempts(): number {
    return this.props.failedLoginAttempts;
  }

  public getLockoutUntil(): Date | undefined {
    return this.props.lockoutUntil;
  }

  public getEmailVerified(): boolean {
    return this.props.emailVerified;
  }

  public getVerificationToken(): string | undefined {
    return this.props.verificationToken;
  }

  public getPasswordResetToken(): string | undefined {
    return this.props.passwordResetToken;
  }

  public getPasswordResetExpiresAt(): Date | undefined {
    return this.props.passwordResetExpiresAt;
  }

  public getMfaSecret(): string | undefined {
    return this.props.mfaSecret;
  }

  public getMfaEnabled(): boolean {
    return this.props.mfaEnabled;
  }

  public getMfaBackupCodes(): string[] {
    return this.props.mfaBackupCodes || [];
  }

  public getPasswordLastChanged(): Date | undefined {
    return this.props.passwordLastChanged;
  }

  public getRoles(): Role[] {
    return this.props.roles || [];
  }

  public getCreatedAt(): Date {
    return this.props.createdAt!;
  }

  public getUpdatedAt(): Date {
    return this.props.updatedAt!;
  }

  public isLocked(): boolean {
    if (this.props.lockoutUntil) {
      return new Date() < this.props.lockoutUntil;
    }
    // LOCKED without an end time was set by an administrator and does not expire.
    return this.props.status === 'LOCKED';
  }

  public recordFailedLogin(maxAttempts: number, lockoutDurationMinutes: number): void {
    if (this.isLocked()) {
      return;
    }
    this.props.failedLoginAttempts++;
    if (this.props.failedLoginAttempts >= maxAttempts) {
      // Only an active account becomes LOCKED. Otherwise the reset below would turn a
      // suspended or unverified account into an active one.
      if (this.props.status === 'ACTIVE') {
        this.props.status = 'LOCKED';
      }
      const lockoutDate = new Date();
      lockoutDate.setMinutes(lockoutDate.getMinutes() + lockoutDurationMinutes);
      this.props.lockoutUntil = lockoutDate;
    }
    this.props.updatedAt = new Date();
  }

  public resetFailedLogins(): void {
    this.props.failedLoginAttempts = 0;
    this.props.lockoutUntil = undefined;
    if (this.props.status === 'LOCKED') {
      this.props.status = 'ACTIVE';
    }
    this.props.updatedAt = new Date();
  }

  public setVerificationToken(token: string): void {
    this.props.verificationToken = token;
    this.props.status = 'PENDING_VERIFICATION';
    this.props.emailVerified = false;
    this.props.updatedAt = new Date();
  }

  public verifyEmail(token: string): void {
    if (this.props.verificationToken !== token) {
      throw new Error('Invalid email verification token.');
    }
    this.props.emailVerified = true;
    this.props.verificationToken = undefined;
    this.props.status = 'ACTIVE';
    this.props.updatedAt = new Date();
  }

  public generatePasswordResetToken(token: string, expiresAt: Date): void {
    this.props.passwordResetToken = token;
    this.props.passwordResetExpiresAt = expiresAt;
    this.props.updatedAt = new Date();
  }

  public verifyAndResetPassword(token: string, newPasswordHash: string): void {
    if (!this.props.passwordResetToken || this.props.passwordResetToken !== token) {
      throw new Error('Invalid password reset token.');
    }
    if (this.props.passwordResetExpiresAt && new Date() > this.props.passwordResetExpiresAt) {
      throw new InvalidRequestException('Password reset token has expired.');
    }
    this.props.passwordHash = newPasswordHash;
    this.props.passwordResetToken = undefined;
    this.props.passwordResetExpiresAt = undefined;
    this.props.passwordLastChanged = new Date();
    this.props.updatedAt = new Date();
  }

  public changePassword(newPasswordHash: string): void {
    this.props.passwordHash = newPasswordHash;
    this.props.passwordLastChanged = new Date();
    this.props.updatedAt = new Date();
  }

  public enableMfa(secret: string, hashedBackupCodes: string[]): void {
    this.props.mfaSecret = secret;
    this.props.mfaBackupCodes = hashedBackupCodes;
    this.props.mfaEnabled = true;
    this.props.updatedAt = new Date();
  }

  public disableMfa(): void {
    this.props.mfaSecret = undefined;
    this.props.mfaBackupCodes = undefined;
    this.props.mfaEnabled = false;
    this.props.updatedAt = new Date();
  }

  public updateRole(role: string): void {
    this.props.role = role;
    this.props.updatedAt = new Date();
  }

  public updateStatus(status: UserProps['status']): void {
    this.props.status = status;
    this.props.isActive = status === 'ACTIVE';
    if (status === 'ACTIVE') {
      this.props.failedLoginAttempts = 0;
      this.props.lockoutUntil = undefined;
    }
    this.props.updatedAt = new Date();
  }

  public updateDepartmentAndTeam(departmentId?: string, teamId?: string): void {
    if (departmentId !== undefined) this.props.departmentId = departmentId;
    if (teamId !== undefined) this.props.teamId = teamId;
    this.props.updatedAt = new Date();
  }

  public assignRole(role: Role): void {
    if (!this.props.roles) {
      this.props.roles = [];
    }
    const exists = this.props.roles.some((r) => r.getId() === role.getId());
    if (!exists) {
      this.props.roles.push(role);
      this.props.updatedAt = new Date();
    }
  }

  public assignRoles(roles: Role[]): void {
    this.props.roles = roles;
    this.props.updatedAt = new Date();
  }

  public removeRole(roleId: string): void {
    if (this.props.roles) {
      const initialLength = this.props.roles.length;
      this.props.roles = this.props.roles.filter((r) => r.getId() !== roleId);
      if (this.props.roles.length !== initialLength) {
        this.props.updatedAt = new Date();
      }
    }
  }
}
