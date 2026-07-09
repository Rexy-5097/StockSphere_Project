import { pgClient } from '../database/db.js';
import { createClient } from 'redis';
import { envConfig } from '../config/env.config.js';

export interface HealthReport {
  status: 'ready' | 'unhealthy';
  timestamp: string;
  uptime: number;
  services: {
    database: 'up' | 'down';
    redis: 'up' | 'down';
    minio: 'up' | 'down';
    aiService: 'up' | 'down';
  };
}

export async function checkLiveness(): Promise<{
  status: string;
  uptime: number;
  timestamp: string;
}> {
  return {
    status: 'healthy',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  };
}

export async function checkReadiness(): Promise<HealthReport> {
  const services = {
    database: 'down' as 'up' | 'down',
    redis: 'down' as 'up' | 'down',
    minio: 'down' as 'up' | 'down',
    aiService: 'up' as 'up' | 'down',
  };

  // Safe mock bypass for environment test bootstrap
  if (process.env.BYPASS_HEALTH_CHECKS === 'true') {
    return {
      status: 'ready',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      services: {
        database: 'up',
        redis: 'up',
        minio: 'up',
        aiService: 'up',
      },
    };
  }

  // 1. Database Check
  try {
    const dbPromise = pgClient`SELECT 1`;
    const timeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('DB Timeout')), 2000)
    );
    await Promise.race([dbPromise, timeout]);
    services.database = 'up';
  } catch (err) {
    console.error('Readiness Check - Database Down:', err);
    services.database = 'down';
  }

  // 2. Redis Check
  let redisClient;
  try {
    redisClient = createClient({
      url: envConfig.REDIS_URL,
      socket: {
        connectTimeout: 2000,
      },
    });
    await redisClient.connect();
    await redisClient.ping();
    services.redis = 'up';
  } catch (err) {
    console.error('Readiness Check - Redis Down:', err);
    services.redis = 'down';
  } finally {
    if (redisClient) {
      await redisClient.disconnect().catch(() => {});
    }
  }

  // 3. MinIO Check
  try {
    const protocol = envConfig.MINIO_USE_SSL ? 'https' : 'http';
    const minioUrl = `${protocol}://${envConfig.MINIO_ENDPOINT}:${envConfig.MINIO_PORT}/minio/health/live`;
    const res = await fetch(minioUrl, { signal: AbortSignal.timeout(2000) });
    if (res.ok) {
      services.minio = 'up';
    } else {
      services.minio = 'down';
    }
  } catch (err) {
    console.error('Readiness Check - MinIO Down:', err);
    services.minio = 'down';
  }

  // 4. AI Service Check
  try {
    const aiUrl = `${envConfig.AI_SERVICE_URL}/health`;
    const res = await fetch(aiUrl, { signal: AbortSignal.timeout(2000) });
    if (res.ok) {
      services.aiService = 'up';
    } else {
      services.aiService = 'down';
    }
  } catch (err) {
    console.error('Readiness Check - AI Service Down:', err);
    services.aiService = 'down';
  }

  const isHealthy =
    services.database === 'up' &&
    services.redis === 'up' &&
    services.minio === 'up' &&
    services.aiService === 'up';

  return {
    status: isHealthy ? 'ready' : 'unhealthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    services,
  };
}
