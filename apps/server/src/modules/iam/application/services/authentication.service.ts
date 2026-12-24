import { IIamRepository } from '../../domain/repositories/iam.repository.interface.js';
import { PasswordService } from './password.service.js';
import { SessionService } from './session.service.js';
import { verifyTOTP } from '../../domain/value-objects/totp.vo.js';
import { ITransactionManager } from '../../../../core/application/transaction.interface.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import { AuthenticationException } from '../../../../core/exceptions/index.js';

export interface LoginResult {
  mfaRequired: boolean;
  accessToken?: string;
  refreshToken?: string;
  userId?: string;
  email?: string;
}

export class AuthenticationService {
  constructor(
    private readonly repo: IIamRepository,
    private readonly passwordService: PasswordService,
    private readonly sessionService: SessionService,
    private readonly txManager: ITransactionManager,
    private readonly uuidGenerator: IUUIDGenerator,
    private readonly maxFailedAttempts: number = 5,
    private readonly lockoutDurationMinutes: number = 15
  ) {}

  public async login(
    email: string,
    password: string,
    ipAddress?: string,
    userAgent?: string,
    deviceName?: string,
    mfaToken?: string,
    requestId?: string,
    correlationId?: string
  ): Promise<LoginResult> {
    // A failed attempt is returned rather than thrown: throwing inside the transaction
    // would roll back the failed-login counter and the audit entry, so an account would
    // never lock.
    const outcome = await this.txManager.execute<LoginResult | AuthenticationException>(
      async () => {
        // 1. Fetch user by email with pessimistic write-lock
        const user = await this.repo.findUserByEmailWithLock(email);
        if (!user || user.getStatus() === 'DELETED') {
          // Log anonymous/not-found failure to prevent user enumeration timings
          await this.repo.saveAuditHistory({
            id: this.uuidGenerator.generate(),
            actionType: 'LOGIN_FAILED_USER_NOT_FOUND',
            ipAddress,
            userAgent,
            requestId,
            correlationId,
          });
          return new AuthenticationException('Invalid credentials.');
        }

        // 2. Lockout Verification
        if (user.isLocked()) {
          await this.repo.saveAuditHistory({
            id: this.uuidGenerator.generate(),
            actorId: user.getId(),
            organizationId: user.getOrganizationId(),
            actionType: 'LOGIN_BLOCKED_LOCKOUT',
            ipAddress,
            userAgent,
            requestId,
            correlationId,
          });
          const until = user.getLockoutUntil();
          return new AuthenticationException(
            until
              ? `Account is temporarily locked. Locked until: ${until.toISOString()}`
              : 'Account is locked. Contact an administrator.'
          );
        }

        // 3. Password Verification
        const match = this.passwordService.verifyPassword(password, user.getPasswordHash());
        if (!match) {
          user.recordFailedLogin(this.maxFailedAttempts, this.lockoutDurationMinutes);
          await this.repo.saveUser(user);

          await this.repo.saveAuditHistory({
            id: this.uuidGenerator.generate(),
            actorId: user.getId(),
            organizationId: user.getOrganizationId(),
            actionType: 'LOGIN_FAILED',
            ipAddress,
            userAgent,
            requestId,
            correlationId,
          });

          return new AuthenticationException('Invalid credentials.');
        }

        // 4. MFA Validation
        if (user.getMfaEnabled()) {
          if (!mfaToken) {
            return { mfaRequired: true, userId: user.getId(), email: user.getEmail() };
          }

          // Verify either TOTP token or Backup Code
          const isTotpValid = verifyTOTP(mfaToken, user.getMfaSecret() || '');
          let isBackupValid = false;

          if (!isTotpValid && user.getMfaBackupCodes().length > 0) {
            // Check backup codes
            const matchedIndex = user
              .getMfaBackupCodes()
              .findIndex((code) => this.passwordService.verifyPassword(mfaToken, code));
            if (matchedIndex !== -1) {
              isBackupValid = true;
              // Remove utilized backup code (single-use policy)
              const remaining = user.getMfaBackupCodes().filter((_, i) => i !== matchedIndex);
              user.enableMfa(user.getMfaSecret() || '', remaining);
            }
          }

          if (!isTotpValid && !isBackupValid) {
            user.recordFailedLogin(this.maxFailedAttempts, this.lockoutDurationMinutes);
            await this.repo.saveUser(user);

            await this.repo.saveAuditHistory({
              id: this.uuidGenerator.generate(),
              actorId: user.getId(),
              organizationId: user.getOrganizationId(),
              actionType: 'LOGIN_FAILED_MFA',
              ipAddress,
              userAgent,
              requestId,
              correlationId,
            });

            return new AuthenticationException('Invalid MFA token.');
          }
        }

        // 5. Success Login Sequence
        user.resetFailedLogins();
        await this.repo.saveUser(user);

        // Create session
        const { accessToken, refreshToken, session } = await this.sessionService.createSession(
          user.getId(),
          user.getOrganizationId(),
          ipAddress,
          userAgent,
          deviceName
        );

        await this.repo.saveAuditHistory({
          id: this.uuidGenerator.generate(),
          actorId: user.getId(),
          organizationId: user.getOrganizationId(),
          actionType: 'LOGIN_SUCCESS',
          targetType: 'session',
          targetId: session.getId(),
          ipAddress,
          userAgent,
          requestId,
          correlationId,
        });

        return { mfaRequired: false, accessToken, refreshToken };
      }
    );

    if (outcome instanceof AuthenticationException) {
      throw outcome;
    }
    return outcome;
  }

  public async logout(
    sessionId: string,
    ipAddress?: string,
    userAgent?: string,
    requestId?: string,
    correlationId?: string
  ): Promise<void> {
    const session = await this.sessionService.getSession(sessionId);
    if (session) {
      await this.sessionService.revokeSession(sessionId);

      await this.repo.saveAuditHistory({
        id: this.uuidGenerator.generate(),
        actorId: session.getUserId(),
        organizationId: session.getOrganizationId(),
        actionType: 'LOGOUT',
        targetType: 'session',
        targetId: sessionId,
        ipAddress,
        userAgent,
        requestId,
        correlationId,
      });
    }
  }
}
