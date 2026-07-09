import { describe, it, expect, vi, beforeEach } from 'vitest';
import { checkLiveness, checkReadiness } from './health.js';
import { pgClient } from '../database/db.js';

// Mock Drizzle/pgClient pg query
vi.mock('../database/db.js', () => {
  const queryMock = vi.fn().mockResolvedValue([{ '1': 1 }]);
  return {
    pgClient: queryMock,
  };
});

// Mock Redis client
vi.mock('redis', () => {
  const connectMock = vi.fn().mockResolvedValue(undefined);
  const pingMock = vi.fn().mockResolvedValue('PONG');
  const disconnectMock = vi.fn().mockResolvedValue(undefined);

  return {
    createClient: vi.fn().mockReturnValue({
      connect: connectMock,
      ping: pingMock,
      disconnect: disconnectMock,
    }),
  };
});

// Mock fetch
const fetchMock = vi.fn();
global.fetch = fetchMock;

describe('Health and Readiness Checks Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('checkLiveness should return healthy immediately', async () => {
    const res = await checkLiveness();
    expect(res.status).toBe('healthy');
    expect(res.uptime).toBeGreaterThanOrEqual(0);
  });

  it('checkReadiness should return ready when all services are responsive', async () => {
    // Mock successful minio and ai service health pings
    fetchMock.mockResolvedValue({ ok: true });

    const report = await checkReadiness();
    expect(report.status).toBe('ready');
    expect(report.services.database).toBe('up');
    expect(report.services.redis).toBe('up');
    expect(report.services.minio).toBe('up');
    expect(report.services.aiService).toBe('up');
  });

  it('checkReadiness should return unhealthy if database is down', async () => {
    vi.mocked(pgClient).mockRejectedValueOnce(new Error('Connection refused'));
    fetchMock.mockResolvedValue({ ok: true });

    const report = await checkReadiness();
    expect(report.status).toBe('unhealthy');
    expect(report.services.database).toBe('down');
    expect(report.services.redis).toBe('up');
    expect(report.services.minio).toBe('up');
    expect(report.services.aiService).toBe('up');
  });

  it('checkReadiness should return unhealthy if minio is down', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('minio')) {
        return Promise.resolve({ ok: false });
      }
      return Promise.resolve({ ok: true });
    });

    const report = await checkReadiness();
    expect(report.status).toBe('unhealthy');
    expect(report.services.minio).toBe('down');
    expect(report.services.aiService).toBe('up');
  });
});
