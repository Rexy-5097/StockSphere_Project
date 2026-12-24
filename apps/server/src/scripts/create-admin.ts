import { randomUUID } from 'crypto';
import { pgClient } from '../core/database/db.js';
import { PasswordService } from '../modules/iam/application/services/password.service.js';
import { User } from '../modules/iam/domain/entities/user.entity.js';
import { IamRepositoryAdapter } from '../modules/iam/infrastructure/persistence/iam.repository.adapter.js';

/**
 * Creates the first administrator, since public sign-up never grants that role.
 * Usage: ADMIN_EMAIL=... ADMIN_PASSWORD=... pnpm --filter @stocksphere/server create-admin
 */
async function createAdmin() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD.');
  }

  const repo = new IamRepositoryAdapter();
  if (await repo.findUserByEmail(email)) {
    throw new Error(`A user with email ${email} already exists.`);
  }

  await repo.saveUser(
    User.create({
      id: randomUUID(),
      email,
      passwordHash: new PasswordService().hashPassword(password),
      role: 'WMS_ADMIN',
      status: 'ACTIVE',
      isActive: true,
      failedLoginAttempts: 0,
      emailVerified: true,
      mfaEnabled: false,
    })
  );
  console.info(`Administrator ${email} created.`);
}

createAdmin()
  .catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pgClient.end());
