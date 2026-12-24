import { IIamRepository } from '../../domain/repositories/iam.repository.interface.js';
import { UserSession } from '../../domain/entities/user-session.entity.js';
import { TokenService } from './token.service.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';
import {
  AuthenticationException,
  ForbiddenException,
  RefreshTokenReuseException,
} from '../../../../core/exceptions/index.js';

export class SessionService {
  constructor(
    private readonly repo: IIamRepository,
    private readonly tokenService: TokenService,
    private readonly uuidGenerator: IUUIDGenerator,
    private readonly accessTtlSeconds: number = 900, // 15 mins
    private readonly refreshTtlSeconds: number = 604800 // 7 days
  ) {}

  public async createSession(
    userId: string,
    organizationId?: string,
    ipAddress?: string,
    userAgent?: string,
    deviceName?: string
  ): Promise<{ accessToken: string; refreshToken: string; session: UserSession }> {
    const user = await this.repo.findUserById(userId);
    if (!user || user.getStatus() !== 'ACTIVE') {
      throw new ForbiddenException('Account is not active. Verify your email first.');
    }

    const sessionId = this.uuidGenerator.generate();
    // Refresh token is a secure JWT that references the session ID
    const refreshToken = this.tokenService.generateToken(
      { sub: userId, type: 'refresh', sessionId },
      this.refreshTtlSeconds
    );

    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.refreshTtlSeconds * 1000);

    const session = UserSession.create({
      id: sessionId,
      userId,
      organizationId,
      token: refreshToken,
      ipAddress,
      userAgent,
      deviceName,
      lastActivity: now,
      expiresAt,
    });

    await this.repo.saveSession(session);

    // Generate short-lived Access Token
    const accessToken = this.tokenService.generateToken(
      {
        sub: userId,
        type: 'access',
        email: user.getEmail(),
        role: user.getRole(),
        orgId: organizationId,
      },
      this.accessTtlSeconds
    );

    return { accessToken, refreshToken, session };
  }

  public async rotateSession(
    refreshToken: string,
    ipAddress?: string,
    userAgent?: string,
    deviceName?: string
  ): Promise<{ accessToken: string; refreshToken: string; session: UserSession }> {
    // 1. Verify token signature and claims
    let claims: Record<string, unknown>;
    try {
      claims = this.tokenService.verifyToken(refreshToken);
    } catch (error) {
      throw new AuthenticationException((error as Error).message);
    }
    if (claims.type !== 'refresh') {
      throw new AuthenticationException('Invalid token type.');
    }

    const sessionId = claims.sessionId as string;
    const userId = claims.sub as string;

    // 2. Fetch session from database
    const session = await this.repo.findSessionById(sessionId);
    if (!session || !session.isValid()) {
      // Replay attack scenario: an already rotated/revoked token was used again. The caller
      // revokes every session once this transaction has rolled back.
      if (session && session.isRevoked()) {
        throw new RefreshTokenReuseException(userId);
      }
      throw new AuthenticationException('Session is expired or revoked.');
    }

    // 3. Revoke current session (single-use token rotation)
    session.revoke();
    await this.repo.saveSession(session);

    // 4. Create brand new session and tokens
    return this.createSession(
      userId,
      session.getOrganizationId(),
      ipAddress,
      userAgent,
      deviceName
    );
  }

  public async revokeSession(sessionId: string): Promise<void> {
    const session = await this.repo.findSessionById(sessionId);
    if (session) {
      session.revoke();
      await this.repo.saveSession(session);
    }
  }

  public async revokeAllSessions(userId: string): Promise<void> {
    const sessions = await this.repo.listSessionsByUserId(userId);
    for (const session of sessions.filter((s) => !s.isRevoked())) {
      session.revoke();
      await this.repo.saveSession(session);
    }
  }

  public async revokeAllOtherSessions(userId: string, currentSessionId: string): Promise<void> {
    await this.repo.revokeAllSessionsExcept(userId, currentSessionId);
  }

  public async getSession(sessionId: string): Promise<UserSession | null> {
    return this.repo.findSessionById(sessionId);
  }

  public async listSessions(userId: string): Promise<UserSession[]> {
    return this.repo.listSessionsByUserId(userId);
  }
}
