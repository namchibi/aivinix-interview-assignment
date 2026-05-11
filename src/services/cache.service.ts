import { CacheUnavailableError } from '../lib/errors.js';

export type CacheStatus = 'hit' | 'miss' | 'stale';

export type CacheResult = {
  ids: number[];
  cacheStatus: CacheStatus;
};

export type ItemsCacheSnapshot = {
  ids: number[];
  freshUntil: number;
  staleUntil: number;
};

export type ItemsCacheStore = {
  get(): Promise<ItemsCacheSnapshot | null>;
  set(snapshot: ItemsCacheSnapshot): Promise<void>;
};

export type ItemsCacheOptions = {
  refresh: () => Promise<number[]>;
  now?: () => number;
  ttlMs: number;
  staleMs: number;
  store?: ItemsCacheStore;
};

export { CacheUnavailableError };

export function createInMemoryItemsCacheStore(): ItemsCacheStore {
  let snapshot: ItemsCacheSnapshot | null = null;

  return {
    async get() {
      return snapshot;
    },
    async set(nextSnapshot) {
      snapshot = nextSnapshot;
    },
  };
}

export function createItemsCacheService(options: ItemsCacheOptions) {
  const now = options.now ?? Date.now;
  const store = options.store ?? createInMemoryItemsCacheStore();
  let inFlightRefresh: Promise<CacheResult> | null = null;

  async function runRefresh(): Promise<CacheResult> {
    const ids = await options.refresh();
    const timestamp = now();

    await store.set({
      ids,
      freshUntil: timestamp + options.ttlMs,
      staleUntil: timestamp + options.staleMs,
    });

    return {
      ids,
      cacheStatus: 'miss',
    };
  }

  function hasUsableStaleCache(snapshot: ItemsCacheSnapshot | null, timestamp: number): boolean {
    return snapshot !== null && timestamp <= snapshot.staleUntil;
  }

  function hasFreshCache(snapshot: ItemsCacheSnapshot | null, timestamp: number): boolean {
    return snapshot !== null && timestamp <= snapshot.freshUntil;
  }

  function startRefresh(snapshot: ItemsCacheSnapshot | null): Promise<CacheResult> {
    if (inFlightRefresh !== null) {
      return inFlightRefresh;
    }

    const refreshPromise = runRefresh()
      .catch((error: unknown) => {
        const fallbackTimestamp = now();

        if (hasUsableStaleCache(snapshot, fallbackTimestamp) && snapshot !== null) {
          return {
            ids: snapshot.ids,
            cacheStatus: 'stale' as const,
          };
        }

        throw new CacheUnavailableError(
          error instanceof Error ? error.message : 'Cached items are unavailable',
        );
      })
      .finally(() => {
        if (inFlightRefresh === refreshPromise) {
          inFlightRefresh = null;
        }
      });

    inFlightRefresh = refreshPromise;
    return refreshPromise;
  }

  async function get(options?: { forceRefresh?: boolean }): Promise<CacheResult> {
    const timestamp = now();
    const forceRefresh = options?.forceRefresh ?? false;
    const snapshot = await store.get();

    if (!forceRefresh && hasFreshCache(snapshot, timestamp) && snapshot !== null) {
      return {
        ids: snapshot.ids,
        cacheStatus: 'hit',
      };
    }

    if (inFlightRefresh !== null) {
      if (snapshot === null) {
        return inFlightRefresh;
      }

      if (!forceRefresh && hasUsableStaleCache(snapshot, timestamp)) {
        return {
          ids: snapshot.ids,
          cacheStatus: 'stale',
        };
      }
    }

    if (!forceRefresh && hasUsableStaleCache(snapshot, timestamp) && snapshot !== null) {
      void startRefresh(snapshot);

      return {
        ids: snapshot.ids,
        cacheStatus: 'stale',
      };
    }

    return startRefresh(snapshot);
  }

  return {
    get,
  };
}
