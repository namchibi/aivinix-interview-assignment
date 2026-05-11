import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../../src/app.js';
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

describe('health route', () => {
  it('returns dependency status when all checks are healthy', async () => {
    const app = createApp({
      config: createTestConfig(),
      healthCheck: async () => ({
        redis: 'up',
        mysql: 'up',
      }),
    });

    const response = await request(app).get('/health').expect(200);

    expect(response.body).toEqual({
      ok: true,
      checks: {
        redis: 'up',
        mysql: 'up',
      },
    });
  });

  it('returns 503 when any dependency check is down', async () => {
    const app = createApp({
      config: createTestConfig(),
      healthCheck: async () => ({
        redis: 'up',
        mysql: 'down',
      }),
    });

    const response = await request(app).get('/health').expect(503);

    expect(response.body).toEqual({
      ok: false,
      checks: {
        redis: 'up',
        mysql: 'down',
      },
    });
  });
});
