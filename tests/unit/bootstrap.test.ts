import { describe, expect, it, vi } from 'vitest';
import { Pool } from 'mysql2/promise';

import { createProductionApp } from '../../src/bootstrap.js';
import { AppConfig } from '../../src/lib/config.js';

function createTestConfig(): AppConfig {
  return {
    port: 8080,
    pokeApiBaseUrl: 'https://pokeapi.co/api/v2',
    itemsCacheTtlMs: 60_000,
    itemsCacheStaleMs: 300_000,
    itemDetailsTtlMs: 60_000,
    rateLimitWindowMs: 60_000,
    rateLimitMaxRequests: 60,
    upstreamTimeoutMs: 5_000,
    upstreamRetryCount: 0,
    redisUrl: 'redis://127.0.0.1:6379',
    redisItemsCacheKey: 'test:items:list:v1',
    mysqlHost: '127.0.0.1',
    mysqlPort: 3306,
    mysqlUser: 'aivinix',
    mysqlPassword: 'aivinix',
    mysqlDatabase: 'aivinix_test',
  };
}

describe('createProductionApp', () => {
  it('cleans up connected dependencies if schema initialization fails', async () => {
    const redisClient = {
      connect: vi.fn().mockResolvedValue(undefined),
      get: vi.fn(),
      set: vi.fn(),
      ping: vi.fn(),
      quit: vi.fn().mockResolvedValue(undefined),
    };
    const mysqlPool = {
      query: vi.fn(),
      execute: vi.fn(),
      end: vi.fn().mockResolvedValue(undefined),
    };

    await expect(
      createProductionApp({
        config: createTestConfig(),
        createRedisClient: () => redisClient,
        createMySqlPool: () => mysqlPool as unknown as Pick<Pool, 'query' | 'execute' | 'end'>,
        initializeSchema: vi.fn().mockRejectedValue(new Error('schema failed')),
        logger: {
          error() {},
        },
      }),
    ).rejects.toThrow('schema failed');

    expect(redisClient.connect).toHaveBeenCalledTimes(1);
    expect(redisClient.quit).toHaveBeenCalledTimes(1);
    expect(mysqlPool.end).toHaveBeenCalledTimes(1);
  });
});
