import { createHmac, timingSafeEqual } from 'crypto';

export class TokenService {
  constructor(
    private readonly secret: string,
    private readonly issuer: string = 'StockSphere',
    private readonly audience: string = 'StockSphereApp',
    private readonly clockSkewSeconds: number = 60
  ) {
    if (!this.secret || this.secret.trim().length === 0) {
      throw new Error('JWT secret must be configured.');
    }
  }

  public generateToken(payload: Record<string, unknown>, expiresInSeconds: number): string {
    const header = { alg: 'HS256', typ: 'JWT' };
    const now = Math.floor(Date.now() / 1000);
    const completePayload = {
      ...payload,
      iss: this.issuer,
      aud: this.audience,
      iat: now,
      nbf: now,
      exp: now + expiresInSeconds,
    };

    const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
    const payloadB64 = Buffer.from(JSON.stringify(completePayload)).toString('base64url');
    const signature = this.sign(`${headerB64}.${payloadB64}`);

    return `${headerB64}.${payloadB64}.${signature}`;
  }

  public verifyToken(token: string): Record<string, unknown> {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid token format.');
    }
    const [headerB64, payloadB64, signature] = parts;
    const expectedSignature = this.sign(`${headerB64}.${payloadB64}`);

    // Protect against timing attacks using timingSafeEqual
    const sigBuffer = Buffer.from(signature, 'utf8');
    const expectedSigBuffer = Buffer.from(expectedSignature, 'utf8');

    if (
      sigBuffer.length !== expectedSigBuffer.length ||
      !timingSafeEqual(sigBuffer, expectedSigBuffer)
    ) {
      throw new Error('Invalid signature.');
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    } catch {
      throw new Error('Invalid payload JSON.');
    }

    const now = Math.floor(Date.now() / 1000);

    // Validate standard claims
    if (payload.iss && payload.iss !== this.issuer) {
      throw new Error('Invalid issuer.');
    }
    if (payload.aud && payload.aud !== this.audience) {
      throw new Error('Invalid audience.');
    }
    if (
      payload.exp &&
      typeof payload.exp === 'number' &&
      now > payload.exp + this.clockSkewSeconds
    ) {
      throw new Error('Token has expired.');
    }
    if (
      payload.nbf &&
      typeof payload.nbf === 'number' &&
      now < payload.nbf - this.clockSkewSeconds
    ) {
      throw new Error('Token not active yet.');
    }

    return payload;
  }

  private sign(data: string): string {
    return createHmac('sha256', this.secret).update(data).digest('base64url');
  }
}
