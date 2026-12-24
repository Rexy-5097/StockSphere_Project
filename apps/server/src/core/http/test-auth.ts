import { randomUUID } from 'crypto';
import request from 'supertest';
import { FastifyInstance } from 'fastify';
import { envConfig } from '../config/env.config.js';
import { TokenService } from '../../modules/iam/application/services/token.service.js';
import { User } from '../../modules/iam/domain/entities/user.entity.js';
import { IamRepositoryAdapter } from '../../modules/iam/infrastructure/persistence/iam.repository.adapter.js';

/**
 * Test helper: stores a real, active user and returns a supertest agent that sends a
 * genuine access token, so integration tests go through the same checks as production.
 */
export async function createAuthenticatedAgent(app: FastifyInstance, role = 'WMS_ADMIN') {
  const userId = randomUUID();
  const email = `it-${userId}@stocksphere.test`;
  await new IamRepositoryAdapter().saveUser(
    User.create({
      id: userId,
      email,
      passwordHash: 'unused:unused',
      role,
      status: 'ACTIVE',
      isActive: true,
      failedLoginAttempts: 0,
      emailVerified: true,
      mfaEnabled: false,
    })
  );
  const token = new TokenService(
    envConfig.JWT_ACCESS_SECRET,
    'StockSphere',
    'StockSphereApp'
  ).generateToken({ sub: userId, type: 'access', email, role }, 900);

  const agent = request.agent(app.server);
  agent.set('Authorization', `Bearer ${token}`);
  return { agent, userId, token };
}
