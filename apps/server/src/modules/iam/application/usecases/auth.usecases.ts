import { randomInt } from 'crypto';
import { IIamRepository } from '../../domain/repositories/iam.repository.interface.js';
import { PasswordService } from '../services/password.service.js';
import { SessionService } from '../services/session.service.js';
import { AuthenticationService, LoginResult } from '../services/authentication.service.js';
import { generateSecretBase32 } from '../../domain/value-objects/totp.vo.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import {
  InvalidRequestException,
  NotFoundException,
  RefreshTokenReuseException,
} from '../../../../core/exceptions/index.js';

export class AuthUseCases {
  constructor(
    private readonly repo: IIamRepository,
    private readonly passwordService: PasswordService,
    private readonly sessionService: SessionService,
    private readonly authService: AuthenticationService,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator
  ) {}

  public async login(
    params: {
      email: string;
      password: string;
      ipAddress?: string;
      userAgent?: string;
      deviceName?: string;
      mfaToken?: string;
    },
    context?: { requestId?: string; correlationId?: string }
  ): Promise<LoginResult> {
    return this.authService.login(
      params.email,
      params.password,
      params.ipAddress,
      params.userAgent,
      params.deviceName,
      params.mfaToken,
      context?.requestId,
      context?.correlationId
    );
  }

  public async logout(
    sessionId: string,
    context?: { ipAddress?: string; userAgent?: string; requestId?: string; correlationId?: string }
  ): Promise<void> {
    await this.authService.logout(
      sessionId,
      context?.ipAddress,
      context?.userAgent,
      context?.requestId,
      context?.correlationId
    );
  }

  public async refreshToken(
    params: {
      refreshToken: string;
      ipAddress?: string;
      userAgent?: string;
      deviceName?: string;
    },
    context?: { requestId?: string; correlationId?: string }
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const rotation = this.txManager.execute(async () => {
      const {
        accessToken,
        refreshToken: newRefreshToken,
        session,
      } = await this.sessionService.rotateSession(
        params.refreshToken,
        params.ipAddress,
        params.userAgent,
        params.deviceName
      );

      await this.repo.saveAuditHistory({
        id: this.uuidGenerator.generate(),
        actorId: session.getUserId(),
        organizationId: session.getOrganizationId(),
        actionType: 'TOKEN_ROTATED',
        targetType: 'session',
        targetId: session.getId(),
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        requestId: context?.requestId,
        correlationId: context?.correlationId,
      });

      return { accessToken, refreshToken: newRefreshToken };
    });

    try {
      return await rotation;
    } catch (error) {
      // Runs outside the failed transaction, otherwise the revocations would be rolled back.
      if (error instanceof RefreshTokenReuseException) {
        await this.sessionService.revokeAllSessions(error.userId);
      }
      throw error;
    }
  }

  public async changePassword(
    userId: string,
    params: { oldPassword: string; newPassword: string },
    context?: { ipAddress?: string; userAgent?: string; requestId?: string; correlationId?: string }
  ): Promise<void> {
    await this.txManager.execute(async () => {
      const user = await this.repo.findUserByIdWithLock(userId);
      if (!user) {
        throw new NotFoundException('User not found.');
      }

      // Verify old password
      const match = this.passwordService.verifyPassword(params.oldPassword, user.getPasswordHash());
      if (!match) {
        throw new InvalidRequestException('Invalid old password.');
      }

      // Hash and update new password
      const hashed = this.passwordService.hashPassword(params.newPassword);
      user.changePassword(hashed);
      await this.repo.saveUser(user);

      await this.repo.saveAuditHistory({
        id: this.uuidGenerator.generate(),
        actorId: user.getId(),
        organizationId: user.getOrganizationId(),
        actionType: 'PASSWORD_CHANGED',
        targetType: 'user',
        targetId: user.getId(),
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
        requestId: context?.requestId,
        correlationId: context?.correlationId,
      });
    });
  }

  public async requestPasswordReset(
    email: string,
    context?: { ipAddress?: string; userAgent?: string; requestId?: string; correlationId?: string }
  ): Promise<{ resetToken?: string }> {
    return this.txManager.execute(async () => {
      const user = await this.repo.findUserByEmailWithLock(email);
      if (!user) {
        // Same outcome as a known address, so callers cannot probe which emails exist.
        return {};
      }

      const resetToken = this.uuidGenerator.generate();
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 1); // 1 hour expiration

      user.generatePasswordResetToken(resetToken, expiresAt);
      await this.repo.saveUser(user);

      await this.repo.saveAuditHistory({
        id: this.uuidGenerator.generate(),
        actorId: user.getId(),
        organizationId: user.getOrganizationId(),
        actionType: 'PASSWORD_RESET_REQUESTED',
        targetType: 'user',
        targetId: user.getId(),
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
        requestId: context?.requestId,
        correlationId: context?.correlationId,
      });

      return { resetToken };
    });
  }

  public async resetPassword(
    params: { token: string; newPassword: string },
    context?: { ipAddress?: string; userAgent?: string; requestId?: string; correlationId?: string }
  ): Promise<void> {
    await this.txManager.execute(async () => {
      // Find user with reset token. Let's list users and filter by token to find match.
      const allUsers = await this.repo.listUsers();
      const userMatch = allUsers.find((u) => u.getPasswordResetToken() === params.token);
      if (!userMatch) {
        throw new InvalidRequestException('Invalid or expired password reset token.');
      }

      // Lock user row
      const user = await this.repo.findUserByIdWithLock(userMatch.getId());
      if (!user) {
        throw new NotFoundException('User not found.');
      }

      const hashed = this.passwordService.hashPassword(params.newPassword);
      user.verifyAndResetPassword(params.token, hashed);
      await this.repo.saveUser(user);
      // Whoever held the old password must not stay signed in.
      await this.sessionService.revokeAllSessions(user.getId());

      await this.repo.saveAuditHistory({
        id: this.uuidGenerator.generate(),
        actorId: user.getId(),
        organizationId: user.getOrganizationId(),
        actionType: 'PASSWORD_RESET_COMPLETED',
        targetType: 'user',
        targetId: user.getId(),
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
        requestId: context?.requestId,
        correlationId: context?.correlationId,
      });
    });
  }

  public async verifyEmail(
    token: string,
    context?: { ipAddress?: string; userAgent?: string; requestId?: string; correlationId?: string }
  ): Promise<void> {
    await this.txManager.execute(async () => {
      const allUsers = await this.repo.listUsers();
      const userMatch = allUsers.find((u) => u.getVerificationToken() === token);
      if (!userMatch) {
        throw new InvalidRequestException('Invalid email verification token.');
      }

      const user = await this.repo.findUserByIdWithLock(userMatch.getId());
      if (!user) {
        throw new NotFoundException('User not found.');
      }

      user.verifyEmail(token);
      await this.repo.saveUser(user);

      await this.repo.saveAuditHistory({
        id: this.uuidGenerator.generate(),
        actorId: user.getId(),
        organizationId: user.getOrganizationId(),
        actionType: 'EMAIL_VERIFIED',
        targetType: 'user',
        targetId: user.getId(),
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
        requestId: context?.requestId,
        correlationId: context?.correlationId,
      });
    });
  }

  public async resendVerification(
    userId: string,
    context?: { ipAddress?: string; userAgent?: string; requestId?: string; correlationId?: string }
  ): Promise<{ token: string }> {
    return this.txManager.execute(async () => {
      const user = await this.repo.findUserByIdWithLock(userId);
      if (!user) {
        throw new NotFoundException('User not found.');
      }

      const verificationToken = this.uuidGenerator.generate();
      user.setVerificationToken(verificationToken);
      await this.repo.saveUser(user);

      await this.repo.saveAuditHistory({
        id: this.uuidGenerator.generate(),
        actorId: user.getId(),
        organizationId: user.getOrganizationId(),
        actionType: 'VERIFICATION_EMAIL_RESENT',
        targetType: 'user',
        targetId: user.getId(),
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
        requestId: context?.requestId,
        correlationId: context?.correlationId,
      });

      return { token: verificationToken };
    });
  }

  public async enableMfa(
    userId: string,
    context?: { ipAddress?: string; userAgent?: string; requestId?: string; correlationId?: string }
  ): Promise<{ secret: string; backupCodes: string[] }> {
    return this.txManager.execute(async () => {
      const user = await this.repo.findUserByIdWithLock(userId);
      if (!user) {
        throw new NotFoundException('User not found.');
      }

      const secret = generateSecretBase32();
      // Generate 8 backup codes of 8 digits, hashed
      const rawBackupCodes = Array.from({ length: 8 }, () =>
        randomInt(10000000, 100000000).toString()
      );
      const hashedBackupCodes = rawBackupCodes.map((code) => this.passwordService.hashSecret(code));

      user.enableMfa(secret, hashedBackupCodes);
      await this.repo.saveUser(user);

      await this.repo.saveAuditHistory({
        id: this.uuidGenerator.generate(),
        actorId: user.getId(),
        organizationId: user.getOrganizationId(),
        actionType: 'MFA_ENABLED',
        targetType: 'user',
        targetId: user.getId(),
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
        requestId: context?.requestId,
        correlationId: context?.correlationId,
      });

      return { secret, backupCodes: rawBackupCodes };
    });
  }

  public async disableMfa(
    userId: string,
    context?: { ipAddress?: string; userAgent?: string; requestId?: string; correlationId?: string }
  ): Promise<void> {
    await this.txManager.execute(async () => {
      const user = await this.repo.findUserByIdWithLock(userId);
      if (!user) {
        throw new NotFoundException('User not found.');
      }

      user.disableMfa();
      await this.repo.saveUser(user);

      await this.repo.saveAuditHistory({
        id: this.uuidGenerator.generate(),
        actorId: user.getId(),
        organizationId: user.getOrganizationId(),
        actionType: 'MFA_DISABLED',
        targetType: 'user',
        targetId: user.getId(),
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
        requestId: context?.requestId,
        correlationId: context?.correlationId,
      });
    });
  }

  public async unlockUser(
    userId: string,
    context?: {
      actorId?: string;
      ipAddress?: string;
      userAgent?: string;
      requestId?: string;
      correlationId?: string;
    }
  ): Promise<void> {
    await this.txManager.execute(async () => {
      const user = await this.repo.findUserByIdWithLock(userId);
      if (!user) {
        throw new NotFoundException('User not found.');
      }

      user.resetFailedLogins();
      await this.repo.saveUser(user);

      await this.repo.saveAuditHistory({
        id: this.uuidGenerator.generate(),
        actorId: context?.actorId,
        organizationId: user.getOrganizationId(),
        actionType: 'USER_UNLOCKED',
        targetType: 'user',
        targetId: user.getId(),
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
        requestId: context?.requestId,
        correlationId: context?.correlationId,
      });
    });
  }
}
