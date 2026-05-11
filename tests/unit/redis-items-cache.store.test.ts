import { describe, expect, it } from 'vitest';

import { RedisItemsCacheStore } from '../../src/services/redis-items-cache.store.js';

describe('RedisItemsCacheStore', () => {
  it('returns null instead of throwing for malformed JSON', async () => {
    const store = new RedisItemsCacheStore(
      {
        async get() {
          return '{not-json';
        },
        async set() {},
      },
      'test:key',
    );

    await expect(store.get()).resolves.toBeNull();
  });

  it('returns null for snapshots that contain non-numeric ids', async () => {
    const store = new RedisItemsCacheStore(
      {
        async get() {
          return JSON.stringify({
            ids: ['25'],
            freshUntil: 100,
            staleUntil: 200,
          });
        },
        async set() {},
      },
      'test:key',
    );

    await expect(store.get()).resolves.toBeNull();
  });
});
