import { InvalidRequestException } from '../../../../core/exceptions/index.js';
import { scryptSync, randomBytes, timingSafeEqual } from 'crypto';

export class PasswordService {
  constructor(private readonly minLength: number = 8) {}

  public hashPassword(password: string): string {
    this.validateComplexity(password);
    return this.hashSecret(password);
  }

  /** Hashes generated secrets (e.g. MFA backup codes) that password rules do not apply to. */
  public hashSecret(secret: string): string {
    const salt = randomBytes(16).toString('hex');
    const hash = scryptSync(secret, salt, 64).toString('hex');
    // Format: salt:hash
    return `${salt}:${hash}`;
  }

  public verifyPassword(password: string, storedHashFormat: string): boolean {
    const parts = storedHashFormat.split(':');
    if (parts.length !== 2) {
      return false;
    }
    const [salt, storedHash] = parts;
    const computedHash = scryptSync(password, salt, 64).toString('hex');
    return timingSafeEqual(Buffer.from(computedHash, 'hex'), Buffer.from(storedHash, 'hex'));
  }

  public validateComplexity(password: string): void {
    if (password.length < this.minLength) {
      throw new InvalidRequestException(
        `Password must be at least ${this.minLength} characters long.`
      );
    }
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(password);

    if (!hasUpperCase || !hasLowerCase || !hasNumber || !hasSpecial) {
      throw new InvalidRequestException(
        'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character.'
      );
    }
  }
}
