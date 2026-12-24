import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';
import fp from 'fastify-plugin';
import { createClient } from 'redis';
import { pino } from 'pino';
import { envConfig } from '../config/env.config.js';

const logger = pino({ name: 'rate-limiter' });

let redisClient: ReturnType<typeof createClient> | null = null;
let isRedisConnected = false;
let isConnecting = false;

async function getRedisClient() {
  if (isRedisConnected) {
    return redisClient;
  }

  if (isConnecting) {
    return null;
  }

  if (!redisClient) {
    redisClient = createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379',
      socket: {
        connectTimeout: 1000,
        reconnectStrategy: (retries) => {
          return Math.min(retries * 500, 30000);
        },
      },
    });

    redisClient.on('error', (err) => {
      logger.warn({ err }, 'Redis rate limiter client error');
      isRedisConnected = false;
    });

    redisClient.on('connect', () => {
      isRedisConnected = true;
      isConnecting = false;
      logger.info('Redis rate limiter connected successfully');
    });

    redisClient.on('end', () => {
      isRedisConnected = false;
      isConnecting = false;
    });
  }

  isConnecting = true;
  redisClient.connect().catch((err) => {
    logger.warn({ err }, 'Redis rate limiter connection failed asynchronously');
    isRedisConnected = false;
    isConnecting = false;
  });

  return null;
}

export interface RequestContext {
  requestId: string;
  correlationId: string;
  userId?: string;
  userRole?: string;
  userEmail?: string;
}

export const requestContextStorage = new AsyncLocalStorage<RequestContext>();

const requestContextPluginRaw: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  fastify.addHook('onRequest', async (request, _reply) => {
    const requestId = (request.headers['x-request-id'] as string) || randomUUID();
    const correlationId = (request.headers['x-correlation-id'] as string) || requestId;

    // Attach to Fastify request object for route handlers to access easily
    const reqObj = request as unknown as Record<string, unknown>;
    reqObj.requestId = requestId;
    reqObj.correlationId = correlationId;

    // Store in context propagation thread
    const context: RequestContext = {
      requestId,
      correlationId,
      userId: (request.headers['x-user-id'] as string) || undefined,
      userRole: (request.headers['x-user-role'] as string) || undefined,
      userEmail: (request.headers['x-user-email'] as string) || undefined,
    };

    // Inject request id into request logging instance
    request.log = request.log.child({ requestId, correlationId });

    // Propagate context asynchronously
    requestContextStorage.enterWith(context);
  });

  fastify.addHook('onSend', async (request, reply, payload) => {
    const req = request as unknown as Record<string, unknown>;
    if (req.requestId) {
      reply.header('x-request-id', req.requestId);
    }
    if (req.correlationId) {
      reply.header('x-correlation-id', req.correlationId);
    }
    return payload;
  });
};

const securityHeadersPluginRaw: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  fastify.addHook('onRequest', async (_request, reply) => {
    reply.header('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none';");
    reply.header('X-Frame-Options', 'DENY');
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-XSS-Protection', '1; mode=block');
  });
};

const rateLimitPluginRaw: FastifyPluginAsync = async (fastify: FastifyInstance) => {
  const windowMs = 60 * 1000; // 1 minute
  const maxRequests = envConfig.RATE_LIMIT_MAX; // Requests per IP per windowMs
  const rateLimitCache = new Map<string, number[]>();

  fastify.addHook('onRequest', async (request, reply) => {
    const ip = request.ip;
    const now = Date.now();
    const key = `rate_limit:${ip}`;

    try {
      const client = await getRedisClient();
      if (client) {
        const minTime = now - windowMs;
        const multi = client.multi();
        multi.zRemRangeByScore(key, 0, minTime);
        multi.zAdd(key, { score: now, value: String(now) });
        multi.zCard(key);
        multi.expire(key, Math.ceil(windowMs / 1000));

        const results = await multi.exec();
        const requestCount = results[2] as number;

        if (requestCount > maxRequests) {
          return reply.status(429).send({
            statusCode: 429,
            error: 'Too Many Requests',
            message: 'Rate limit exceeded. Please try again later.',
          });
        }
        return;
      }
    } catch (err) {
      if (envConfig.NODE_ENV === 'production') {
        logger.error({ err, ip }, 'Rate limiter degraded - Redis error');
      }
      isRedisConnected = false;
      redisClient = null;
    }

    // Fallback: only in development or testing
    if (envConfig.NODE_ENV !== 'production') {
      if (!rateLimitCache.has(ip)) {
        rateLimitCache.set(ip, []);
      }

      const requests = rateLimitCache.get(ip)!;
      const activeRequests = requests.filter((time) => now - time < windowMs);
      activeRequests.push(now);
      rateLimitCache.set(ip, activeRequests);

      if (activeRequests.length > maxRequests) {
        return reply.status(429).send({
          statusCode: 429,
          error: 'Too Many Requests',
          message: 'Rate limit exceeded. Please try again later.',
        });
      }
    } else {
      logger.warn({ ip }, 'Rate limiter degraded - running without rate limiting in production');
    }
  });
};

export const requestContextPlugin = fp(requestContextPluginRaw);
export const securityHeadersPlugin = fp(securityHeadersPluginRaw);
export const rateLimitPlugin = fp(rateLimitPluginRaw);
