import { describe, it, expect } from 'vitest';
import { User } from './entities/user.entity.js';
import { Organization } from './entities/organization.entity.js';
import { Permission } from './entities/permission.entity.js';
import { generateTOTP, verifyTOTP, generateSecretBase32 } from './value-objects/totp.vo.js';

describe('IAM Bounded Context Domain Layer Unit Tests', () => {
  describe('Organization Entity', () => {
    it('should create an active organization', () => {
      const org = Organization.create({
        id: 'org-1',
        code: 'ORG-001',
        legalName: 'Acme Logistics LLC',
        displayName: 'Acme Logistics',
        status: 'ACTIVE',
      });

      expect(org.getId()).toBe('org-1');
      expect(org.getCode()).toBe('ORG-001');
      expect(org.getStatus()).toBe('ACTIVE');
    });

    it('should throw error when code or legalName is empty', () => {
      expect(() => {
        Organization.create({
          id: 'org-1',
          code: '',
          legalName: 'Acme',
          displayName: 'Acme',
          status: 'ACTIVE',
        });
      }).toThrow('Organization code cannot be empty.');
    });

    it('should suspend and reactivate', () => {
      const org = Organization.create({
        id: 'org-1',
        code: 'ORG-001',
        legalName: 'Acme Logistics LLC',
        displayName: 'Acme Logistics',
        status: 'ACTIVE',
      });

      org.suspend();
      expect(org.getStatus()).toBe('SUSPENDED');

      org.activate();
      expect(org.getStatus()).toBe('ACTIVE');
    });
  });

  describe('Permission Entity', () => {
    it('should format permissions slug resource.action', () => {
      const p = Permission.create({
        id: 'p-1',
        resource: 'Inventory',
        action: 'Read',
      });

      expect(p.getSlug()).toBe('inventory.read');
    });
  });

  describe('User Entity Lockout Policy', () => {
    const makeUser = () =>
      User.create({
        id: 'u-1',
        email: 'john@acme.com',
        passwordHash: 'hashed-pwd',
        role: 'PICKER_PACKER',
        status: 'ACTIVE',
        isActive: true,
        failedLoginAttempts: 0,
        emailVerified: true,
        mfaEnabled: false,
      });

    it('should validate email format', () => {
      expect(() => {
        User.create({
          id: 'u-1',
          email: 'invalid-email',
          passwordHash: 'hashed-pwd',
          role: 'PICKER_PACKER',
          status: 'ACTIVE',
          isActive: true,
          failedLoginAttempts: 0,
          emailVerified: true,
          mfaEnabled: false,
        });
      }).toThrow('Invalid email format: invalid-email');
    });

    it('should lock user account after max failed logins', () => {
      const user = makeUser();

      // Record 4 failed logins
      for (let i = 0; i < 4; i++) {
        user.recordFailedLogin(5, 15);
      }
      expect(user.getFailedLoginAttempts()).toBe(4);
      expect(user.isLocked()).toBe(false);

      // Record 5th failed login
      user.recordFailedLogin(5, 15);
      expect(user.getFailedLoginAttempts()).toBe(5);
      expect(user.getStatus()).toBe('LOCKED');
      expect(user.isLocked()).toBe(true);
      expect(user.getLockoutUntil()).toBeDefined();

      // Reset
      user.resetFailedLogins();
      expect(user.getFailedLoginAttempts()).toBe(0);
      expect(user.isLocked()).toBe(false);
      expect(user.getStatus()).toBe('ACTIVE');
    });
  });

  describe('TOTP Value Object', () => {
    it('should generate verify TOTP tokens correctly', () => {
      const secret = generateSecretBase32();
      expect(secret.length).toBe(16);

      const counter = Math.floor(Date.now() / 1000 / 30);
      const token = generateTOTP(secret, counter);
      expect(token.length).toBe(6);

      const verify = verifyTOTP(token, secret);
      expect(verify).toBe(true);
    });
  });
});
