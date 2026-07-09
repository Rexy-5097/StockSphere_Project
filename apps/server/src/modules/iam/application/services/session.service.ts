import { IIamRepository } from '../../domain/repositories/iam.repository.interface.js';
import { UserSession } from '../../domain/entities/user-session.entity.js';
import { TokenService } from './token.service.js';
import { IUUIDGenerator } from '../../../../core/application/uuid.interface.js';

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
      throw new Error('User account is inactive or not found.');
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
    const claims = this.tokenService.verifyToken(refreshToken);
    if (claims.type !== 'refresh') {
      throw new Error('Invalid token type.');
    }

    const sessionId = claims.sessionId as string;
    const userId = claims.sub as string;

    // 2. Fetch session from database
    const session = await this.repo.findSessionById(sessionId);
    if (!session || !session.isValid()) {
      // Replay attack scenario: If someone re-uses an already rotated/revoked token, revoke all sessions for safety!
      if (session && session.isRevoked()) {
        const allSessions = await this.repo.listSessionsByUserId(userId);
        for (const s of allSessions) {
          s.revoke();
          await this.repo.saveSession(s);
        }
        throw new Error(
          'Security Alert: Refresh token has already been rotated. Revoking all sessions.'
        );
      }
      throw new Error('Session is expired or revoked.');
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
