import { createPool, Pool } from 'mysql2/promise';
import { createClient, RedisClientType } from 'redis';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createProductionApp } from '../../src/bootstrap.js';
import { HttpClient } from '../../src/clients/http.client.js';
import { AppConfig } from '../../src/lib/config.js';
import { HttpStatusError } from '../../src/lib/errors.js';
import {
  initializeItemDetailsSchema,
  MySqlItemDetailsRepository,
} from '../../src/services/mysql-item-details.repository.js';
import { RedisItemsCacheStore } from '../../src/services/redis-items-cache.store.js';

const describeDocker =
  process.env.RUN_DOCKER_INTEGRATION === '1' ? describe : describe.skip;

class FakeHttpClient implements HttpClient {
  public readonly callCounts = new Map<string, number>();

  constructor(private readonly responses: Map<string, unknown>) {}

  async getJson<T>(url: string): Promise<T> {
    this.callCounts.set(url, (this.callCounts.get(url) ?? 0) + 1);

    if (!this.responses.has(url)) {
      throw new Error(`Unexpected URL: ${url}`);
    }

    const value = this.responses.get(url);

    if (value instanceof Error) {
      throw value;
    }

    return value as T;
  }
}

function createDockerTestConfig(): AppConfig {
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
    redisUrl: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
    redisItemsCacheKey: process.env.REDIS_ITEMS_CACHE_KEY ?? 'test:items:list:docker',
    mysqlHost: process.env.MYSQL_HOST ?? '127.0.0.1',
    mysqlPort: Number.parseInt(process.env.MYSQL_PORT ?? '3306', 10),
    mysqlUser: process.env.MYSQL_USER ?? 'aivinix',
    mysqlPassword: process.env.MYSQL_PASSWORD ?? 'aivinix',
    mysqlDatabase: process.env.MYSQL_DATABASE ?? 'aivinix',
  };
}

describeDocker('docker-backed integration', () => {
  let pool: Pool;
  let redisClient: RedisClientType;

  beforeAll(async () => {
    const config = createDockerTestConfig();

    pool = createPool({
      host: config.mysqlHost,
      port: config.mysqlPort,
      user: config.mysqlUser,
      password: config.mysqlPassword,
      database: config.mysqlDatabase,
    });
    await initializeItemDetailsSchema(pool);

    redisClient = createClient({
      url: config.redisUrl,
    });
    await redisClient.connect();
  });

  beforeEach(async () => {
    const config = createDockerTestConfig();

    await pool.execute('DELETE FROM pokemon_item_details');
    await redisClient.del(config.redisItemsCacheKey);
  });

  afterAll(async () => {
    await Promise.all([redisClient.quit(), pool.end()]);
  });

  it('uses Redis for list caching across repeated requests', async () => {
    const config = createDockerTestConfig();
    const httpClient = new FakeHttpClient(
      new Map<string, unknown>([
        [
          'https://pokeapi.co/api/v2/pokemon',
          {
            results: [{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' }],
            next: 'https://pokeapi.co/api/v2/pokemon?offset=1&limit=1',
          },
        ],
        [
          'https://pokeapi.co/api/v2/pokemon?offset=1&limit=1',
          {
            results: [{ name: 'ivysaur', url: 'https://pokeapi.co/api/v2/pokemon/2/' }],
            next: null,
          },
        ],
      ]),
    );
    const productionApp = await createProductionApp({
      config,
      httpClient,
      logger: {
        error() {},
      },
    });

    const firstResponse = await request(productionApp.app).get('/items').expect(200);
    const secondResponse = await request(productionApp.app).get('/items').expect(200);

    expect(firstResponse.body).toEqual([1, 2]);
    expect(firstResponse.headers['x-cache']).toBe('MISS');
    expect(secondResponse.body).toEqual([1, 2]);
    expect(secondResponse.headers['x-cache']).toBe('HIT');
    expect(httpClient.callCounts.get('https://pokeapi.co/api/v2/pokemon')).toBe(1);

    await productionApp.close();
  });

  it('persists item detail snapshots in MySQL and serves fresh repeats without upstream calls', async () => {
    const config = createDockerTestConfig();
    const httpClient = new FakeHttpClient(
      new Map<string, unknown>([
        [
          'https://pokeapi.co/api/v2/pokemon/25',
          {
            id: 25,
            name: 'pikachu',
            types: [{ type: { name: 'electric' } }],
            species: { url: 'https://pokeapi.co/api/v2/pokemon-species/25/' },
          },
        ],
        [
          'https://pokeapi.co/api/v2/pokemon-species/25/',
          {
            flavor_text_entries: [
              {
                flavor_text: 'When several of these Pokemon gather,\n electricity could build.',
                language: { name: 'en' },
              },
            ],
          },
        ],
      ]),
    );
    const repository = new MySqlItemDetailsRepository(pool);
    const productionApp = await createProductionApp({
      config,
      httpClient,
      logger: {
        error() {},
      },
    });

    const firstResponse = await request(productionApp.app).get('/items/25').expect(200);
    const secondResponse = await request(productionApp.app).get('/items/25').expect(200);
    const savedRecord = await repository.getById(25);

    expect(firstResponse.body).toEqual({
      id: 25,
      name: 'pikachu',
      description: 'When several of these Pokemon gather, electricity could build.',
      types: ['electric'],
    });
    expect(secondResponse.body).toEqual(firstResponse.body);
    expect(savedRecord?.name).toBe('pikachu');
    expect(httpClient.callCounts.get('https://pokeapi.co/api/v2/pokemon/25')).toBe(1);
    expect(httpClient.callCounts.get('https://pokeapi.co/api/v2/pokemon-species/25/')).toBe(1);

    await productionApp.close();
  });

  it('returns a 503 when the Redis-backed list cache cannot refresh and no snapshot exists', async () => {
    const config = createDockerTestConfig();
    const httpClient = new FakeHttpClient(
      new Map<string, unknown>([
        [
          'https://pokeapi.co/api/v2/pokemon',
          new HttpStatusError(500, 'https://pokeapi.co/api/v2/pokemon'),
        ],
      ]),
    );
    const productionApp = await createProductionApp({
      config,
      httpClient,
      logger: {
        error() {},
      },
    });

    const response = await request(productionApp.app).get('/items').expect(503);

    expect(response.body).toEqual({
      error: {
        code: 'CACHE_UNAVAILABLE',
        message: 'Upstream request failed with status 500.',
      },
    });

    await productionApp.close();
  });

  it('falls back to a stale MySQL detail snapshot when upstream refresh fails', async () => {
    const config = createDockerTestConfig();
    const repository = new MySqlItemDetailsRepository(pool);

    await repository.save({
      id: 25,
      name: 'pikachu',
      description: 'Persisted fallback.',
      types: ['electric'],
      fetchedAtMs: Date.now() - (config.itemDetailsTtlMs + 1_000),
    });

    const httpClient = new FakeHttpClient(
      new Map<string, unknown>([
        [
          'https://pokeapi.co/api/v2/pokemon/25',
          new HttpStatusError(500, 'https://pokeapi.co/api/v2/pokemon/25'),
        ],
      ]),
    );
    const productionApp = await createProductionApp({
      config,
      httpClient,
      logger: {
        error() {},
      },
    });

    const response = await request(productionApp.app).get('/items/25').expect(200);

    expect(response.body).toEqual({
      id: 25,
      name: 'pikachu',
      description: 'Persisted fallback.',
      types: ['electric'],
    });

    await productionApp.close();
  });
});
