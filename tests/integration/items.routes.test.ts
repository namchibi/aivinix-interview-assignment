import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { HttpClient } from '../../src/clients/http.client.js';
import { createApp } from '../../src/app.js';
import { AppConfig } from '../../src/lib/config.js';
import { HttpStatusError, UpstreamTimeoutAppError } from '../../src/lib/errors.js';
import { ItemDetailsRepository } from '../../src/services/item-details.repository.js';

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

describe('items routes', () => {
  it('returns ids from paginated upstream data and then serves cache hits', async () => {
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
    const app = createApp({
      config: createTestConfig(),
      httpClient,
    });

    const firstResponse = await request(app).get('/items').expect(200);
    const secondResponse = await request(app).get('/items').expect(200);

    expect(firstResponse.body).toEqual([1, 2]);
    expect(firstResponse.headers['x-cache']).toBe('MISS');
    expect(secondResponse.body).toEqual([1, 2]);
    expect(secondResponse.headers['x-cache']).toBe('HIT');
    expect(httpClient.callCounts.get('https://pokeapi.co/api/v2/pokemon')).toBe(1);
  });

  it('applies limit after the cached snapshot is available', async () => {
    const httpClient = new FakeHttpClient(
      new Map<string, unknown>([
        [
          'https://pokeapi.co/api/v2/pokemon',
          {
            results: [
              { name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' },
              { name: 'ivysaur', url: 'https://pokeapi.co/api/v2/pokemon/2/' },
            ],
            next: null,
          },
        ],
      ]),
    );
    const app = createApp({
      config: createTestConfig(),
      httpClient,
    });

    const response = await request(app).get('/items?limit=1').expect(200);

    expect(response.body).toEqual([1]);
  });

  it('rejects malformed limit values instead of truncating them', async () => {
    const httpClient = new FakeHttpClient(
      new Map<string, unknown>([
        [
          'https://pokeapi.co/api/v2/pokemon',
          {
            results: [{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' }],
            next: null,
          },
        ],
      ]),
    );
    const app = createApp({
      config: createTestConfig(),
      httpClient,
    });

    const response = await request(app).get('/items?limit=1abc').expect(400);

    expect(response.body).toEqual({
      error: {
        code: 'INVALID_QUERY',
        message: "Query parameter 'limit' must be a positive integer.",
      },
    });
  });

  it('supports forceRefresh=true by bypassing the cached snapshot', async () => {
    const httpClient = new FakeHttpClient(
      new Map<string, unknown>([
        [
          'https://pokeapi.co/api/v2/pokemon',
          {
            results: [
              { name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' },
            ],
            next: null,
          },
        ],
      ]),
    );
    const app = createApp({
      config: createTestConfig(),
      httpClient,
    });

    await request(app).get('/items').expect(200);
    const response = await request(app).get('/items?forceRefresh=true').expect(200);

    expect(response.body).toEqual([1]);
    expect(response.headers['x-cache']).toBe('MISS');
    expect(httpClient.callCounts.get('https://pokeapi.co/api/v2/pokemon')).toBe(2);
  });

  it('returns 429 when the /items rate limit is exceeded', async () => {
    const httpClient = new FakeHttpClient(
      new Map<string, unknown>([
        [
          'https://pokeapi.co/api/v2/pokemon',
          {
            results: [{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' }],
            next: null,
          },
        ],
      ]),
    );
    const app = createApp({
      config: {
        ...createTestConfig(),
        rateLimitMaxRequests: 2,
        rateLimitWindowMs: 60_000,
      },
      httpClient,
    });

    await request(app).get('/items').expect(200);
    await request(app).get('/items').expect(200);
    const response = await request(app).get('/items').expect(429);

    expect(response.body).toEqual({
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests. Please try again later.',
      },
    });
    expect(response.headers['retry-after']).toBe('60');
  });

  it('resets the /items rate limit after the configured window elapses', async () => {
    const httpClient = new FakeHttpClient(
      new Map<string, unknown>([
        [
          'https://pokeapi.co/api/v2/pokemon',
          {
            results: [{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' }],
            next: null,
          },
        ],
      ]),
    );
    let currentTime = 1_000;
    const app = createApp({
      config: {
        ...createTestConfig(),
        rateLimitMaxRequests: 1,
        rateLimitWindowMs: 10_000,
      },
      httpClient,
      now: () => currentTime,
    });

    await request(app).get('/items').expect(200);
    await request(app).get('/items').expect(429);

    currentTime += 10_000;

    await request(app).get('/items').expect(200);
  });

  it('returns item detail with selected fields only', async () => {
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
          'https://pokeapi.co/api/v2/pokemon-species/25',
          {
            flavor_text_entries: [],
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
    const app = createApp({
      config: createTestConfig(),
      httpClient,
    });

    const response = await request(app).get('/items/25').expect(200);

    expect(response.body).toEqual({
      id: 25,
      name: 'pikachu',
      description: 'When several of these Pokemon gather, electricity could build.',
      types: ['electric'],
    });
  });

  it('serves repeated item detail requests from the repository cache while the entry is fresh', async () => {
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
                flavor_text: 'Stores electricity in its cheeks.',
                language: { name: 'en' },
              },
            ],
          },
        ],
      ]),
    );
    const app = createApp({
      config: createTestConfig(),
      httpClient,
    });

    const firstResponse = await request(app).get('/items/25').expect(200);
    const secondResponse = await request(app).get('/items/25').expect(200);

    expect(firstResponse.body).toEqual(secondResponse.body);
    expect(httpClient.callCounts.get('https://pokeapi.co/api/v2/pokemon/25')).toBe(1);
    expect(httpClient.callCounts.get('https://pokeapi.co/api/v2/pokemon-species/25/')).toBe(1);
  });

  it('rejects invalid item ids', async () => {
    const app = createApp({
      config: createTestConfig(),
      httpClient: new FakeHttpClient(new Map()),
    });

    const response = await request(app).get('/items/not-a-number').expect(400);

    expect(response.body).toEqual({
      error: {
        code: 'INVALID_ITEM_ID',
        message: "Path parameter 'id' must be a positive integer.",
      },
    });
  });

  it('returns not found when the upstream item is missing', async () => {
    const httpClient = new FakeHttpClient(
      new Map<string, unknown>([
        [
          'https://pokeapi.co/api/v2/pokemon/9999',
          new HttpStatusError(404, 'https://pokeapi.co/api/v2/pokemon/9999'),
        ],
      ]),
    );
    const app = createApp({
      config: createTestConfig(),
      httpClient,
    });

    const response = await request(app).get('/items/9999').expect(404);

    expect(response.body.error.code).toBe('ITEM_NOT_FOUND');
  });

  it('returns upstream timeout errors without leaking internal details', async () => {
    const httpClient = new FakeHttpClient(
      new Map<string, unknown>([
        ['https://pokeapi.co/api/v2/pokemon/25', new UpstreamTimeoutAppError()],
      ]),
    );
    const app = createApp({
      config: createTestConfig(),
      httpClient,
    });

    const response = await request(app).get('/items/25').expect(504);

    expect(response.body).toEqual({
      error: {
        code: 'UPSTREAM_TIMEOUT',
        message: 'Upstream request timed out',
      },
    });
    expect(JSON.stringify(response.body)).not.toContain('stack');
  });

  it('returns upstream errors for non-timeout failures', async () => {
    const httpClient = new FakeHttpClient(
      new Map<string, unknown>([
        [
          'https://pokeapi.co/api/v2/pokemon/25',
          new HttpStatusError(500, 'https://pokeapi.co/api/v2/pokemon/25'),
        ],
      ]),
    );
    const app = createApp({
      config: createTestConfig(),
      httpClient,
    });

    const response = await request(app).get('/items/25').expect(502);

    expect(response.body.error.code).toBe('UPSTREAM_ERROR');
  });

  it('still returns item detail when repository writes fail after a successful upstream fetch', async () => {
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
                flavor_text: 'Stores power in its cheeks.',
                language: { name: 'en' },
              },
            ],
          },
        ],
      ]),
    );
    const itemDetailsRepository: ItemDetailsRepository = {
      async getById() {
        return null;
      },
      async save() {
        throw new Error('mysql write failed');
      },
    };
    const app = createApp({
      config: createTestConfig(),
      httpClient,
      itemDetailsRepository,
      logger: {
        error() {},
      },
    });

    const response = await request(app).get('/items/25').expect(200);

    expect(response.body).toEqual({
      id: 25,
      name: 'pikachu',
      description: 'Stores power in its cheeks.',
      types: ['electric'],
    });
  });

  it('falls back to upstream when repository reads fail', async () => {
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
                flavor_text: 'Powers itself up with stored energy.',
                language: { name: 'en' },
              },
            ],
          },
        ],
      ]),
    );
    const itemDetailsRepository: ItemDetailsRepository = {
      async getById() {
        throw new Error('mysql read failed');
      },
      async save() {},
    };
    const app = createApp({
      config: createTestConfig(),
      httpClient,
      itemDetailsRepository,
      logger: {
        error() {},
      },
    });

    const response = await request(app).get('/items/25').expect(200);

    expect(response.body).toEqual({
      id: 25,
      name: 'pikachu',
      description: 'Powers itself up with stored energy.',
      types: ['electric'],
    });
  });
});
