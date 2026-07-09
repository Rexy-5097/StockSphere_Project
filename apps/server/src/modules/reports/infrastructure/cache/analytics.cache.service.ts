import { createClient } from 'redis';
import { pino } from 'pino';
import * as crypto from 'crypto';

const logger = pino({ name: 'analytics-cache' });

// ─── TTL Strategy ─────────────────────────────────────────────────────────────
// Dashboard:       60s  — frequently polled, data changes with every stock op
// Standard reports: 120s — moderate freshness requirement
// Heavy reports:   300s — ABC/XYZ/aging/turnover change slowly

export const AnalyticsCacheTTL = {
  DASHBOARD: 60,
  STANDARD: 120,
  HEAVY: 300,
} as const;

// ─── Redis Client (singleton) ─────────────────────────────────────────────────

let redisClient: ReturnType<typeof createClient> | null = null;

async function getRedisClient() {
  if (!redisClient) {
    redisClient = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
    redisClient.on('error', (err) =>
      logger.warn({ err }, 'Redis client error — analytics cache degraded')
    );
    await redisClient.connect().catch((err) => {
      logger.warn({ err }, 'Redis connection failed — analytics will bypass cache');
      redisClient = null;
    });
  }
  return redisClient;
}

// ─── Cache Service ────────────────────────────────────────────────────────────

export class AnalyticsCacheService {
  /**
   * Builds a deterministic cache key from the report name and filter params.
   * Uses SHA-256 of the JSON-serialised filters for a compact fixed-length key.
   */
  public buildKey(report: string, filters: Record<string, unknown> = {}): string {
    const hash = crypto
      .createHash('sha256')
      .update(JSON.stringify(filters))
      .digest('hex')
      .slice(0, 12);
    return `analytics:${report}:${hash}`;
  }

  public async get<T>(key: string): Promise<T | null> {
    try {
      const client = await getRedisClient();
      if (!client) return null;
      const raw = await client.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch (err) {
      logger.warn({ err, key }, 'Cache GET failed — falling through to DB');
      return null;
    }
  }

  public async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    try {
      const client = await getRedisClient();
      if (!client) return;
      await client.setEx(key, ttlSeconds, JSON.stringify(value));
    } catch (err) {
      logger.warn({ err, key }, 'Cache SET failed — continuing without caching');
    }
  }

  /**
   * Cache-aside pattern helper.
   * Checks cache first; on miss, calls loader(), stores result, returns it.
   */
  public async cacheAside<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) {
      logger.debug({ key }, 'Analytics cache HIT');
      return cached;
    }
    const result = await loader();
    await this.set(key, result, ttlSeconds);
    return result;
  }
}
