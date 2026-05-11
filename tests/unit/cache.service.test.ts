import { describe, expect, it, vi } from 'vitest';

import {
  CacheUnavailableError,
  createItemsCacheService,
} from '../../src/services/cache.service.js';

describe('createItemsCacheService', () => {
  it('triggers refresh on cache miss', async () => {
    const refresh = vi.fn().mockResolvedValue([1, 2, 3]);
    const cache = createItemsCacheService({
      refresh,
      now: () => 1_000,
      ttlMs: 100,
      staleMs: 200,
    });

    const result = await cache.get();

    expect(result).toEqual({
      ids: [1, 2, 3],
      cacheStatus: 'miss',
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('returns cached ids on cache hit', async () => {
    const refresh = vi.fn().mockResolvedValue([1, 2, 3]);
    let currentTime = 1_000;
    const cache = createItemsCacheService({
      refresh,
      now: () => currentTime,
      ttlMs: 100,
      staleMs: 200,
    });

    await cache.get();
    currentTime = 1_050;

    const result = await cache.get();

    expect(result).toEqual({
      ids: [1, 2, 3],
      cacheStatus: 'hit',
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('triggers refresh when the cache is expired', async () => {
    const refresh = vi
      .fn()
      .mockResolvedValueOnce([1, 2, 3])
      .mockResolvedValueOnce([4, 5, 6]);
    let currentTime = 1_000;
    const cache = createItemsCacheService({
      refresh,
      now: () => currentTime,
      ttlMs: 100,
      staleMs: 200,
    });

    await cache.get();
    currentTime = 1_400;

    const result = await cache.get();

    expect(result).toEqual({
      ids: [4, 5, 6],
      cacheStatus: 'miss',
    });
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('returns stale data if refresh fails but stale data exists', async () => {
    const refresh = vi
      .fn()
      .mockResolvedValueOnce([1, 2, 3])
      .mockRejectedValueOnce(new Error('upstream failed'));
    let currentTime = 1_000;
    const cache = createItemsCacheService({
      refresh,
      now: () => currentTime,
      ttlMs: 100,
      staleMs: 300,
    });

    await cache.get();
    currentTime = 1_150;

    const result = await cache.get({ forceRefresh: true });

    expect(result).toEqual({
      ids: [1, 2, 3],
      cacheStatus: 'stale',
    });
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('throws a service unavailable error if refresh fails and there is no cached data', async () => {
    const refresh = vi.fn().mockRejectedValue(new Error('upstream failed'));
    const cache = createItemsCacheService({
      refresh,
      now: () => 1_000,
      ttlMs: 100,
      staleMs: 300,
    });

    await expect(cache.get()).rejects.toBeInstanceOf(CacheUnavailableError);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('shares the same refresh promise for simultaneous requests while cache is empty', async () => {
    let resolveRefresh: ((ids: number[]) => void) | undefined;
    const refresh = vi.fn().mockImplementation(
      () =>
        new Promise<number[]>((resolve) => {
          resolveRefresh = resolve;
        }),
    );
    const cache = createItemsCacheService({
      refresh,
      now: () => 1_000,
      ttlMs: 100,
      staleMs: 300,
    });

    const firstRequest = cache.get();
    const secondRequest = cache.get();

    await vi.waitFor(() => {
      expect(refresh).toHaveBeenCalledTimes(1);
    });

    resolveRefresh?.([1, 2, 3]);

    await expect(firstRequest).resolves.toEqual({
      ids: [1, 2, 3],
      cacheStatus: 'miss',
    });
    await expect(secondRequest).resolves.toEqual({
      ids: [1, 2, 3],
      cacheStatus: 'miss',
    });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('returns stale data immediately and refreshes in background during the stale window', async () => {
    let currentTime = 1_000;
    let resolveRefresh: ((ids: number[]) => void) | undefined;
    const refresh = vi
      .fn()
      .mockResolvedValueOnce([1, 2, 3])
      .mockImplementationOnce(
        () =>
          new Promise<number[]>((resolve) => {
            resolveRefresh = resolve;
          }),
      );
    const cache = createItemsCacheService({
      refresh,
      now: () => currentTime,
      ttlMs: 100,
      staleMs: 300,
    });

    await cache.get();
    currentTime = 1_150;

    const result = await cache.get();

    expect(result).toEqual({
      ids: [1, 2, 3],
      cacheStatus: 'stale',
    });
    expect(refresh).toHaveBeenCalledTimes(2);

    resolveRefresh?.([4, 5, 6]);
    await vi.waitFor(async () => {
      currentTime = 1_160;
      await expect(cache.get({ forceRefresh: true })).resolves.toEqual({
        ids: [4, 5, 6],
        cacheStatus: 'miss',
      });
    });
  });
});
