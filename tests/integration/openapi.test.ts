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

describe('OpenAPI documentation', () => {
  it('serves the OpenAPI document', async () => {
    const app = createApp({
      config: createTestConfig(),
    });

    const response = await request(app).get('/openapi.json').expect(200);

    expect(response.body.paths['/items']).toBeDefined();
    expect(response.body.paths['/items/{id}']).toBeDefined();
  });

  it('serves Swagger UI', async () => {
    const app = createApp({
      config: createTestConfig(),
    });

    const response = await request(app).get('/api-docs/').expect(200);

    expect(response.text).toContain('Swagger UI');
  });
});
