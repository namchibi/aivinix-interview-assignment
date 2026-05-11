import { ItemsCacheSnapshot, ItemsCacheStore } from './cache.service.js';

type RedisKeyValueClient = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<unknown>;
};

export class RedisItemsCacheStore implements ItemsCacheStore {
  constructor(
    private readonly redisClient: RedisKeyValueClient,
    private readonly cacheKey: string,
  ) {}

  async get(): Promise<ItemsCacheSnapshot | null> {
    const rawValue = await this.redisClient.get(this.cacheKey);

    if (rawValue === null) {
      return null;
    }

    let parsed: Partial<ItemsCacheSnapshot>;

    try {
      parsed = JSON.parse(rawValue) as Partial<ItemsCacheSnapshot>;
    } catch {
      return null;
    }

    if (
      !Array.isArray(parsed.ids) ||
      parsed.ids.some((id) => !Number.isInteger(id) || id <= 0) ||
      typeof parsed.freshUntil !== 'number' ||
      typeof parsed.staleUntil !== 'number'
    ) {
      return null;
    }

    return {
      ids: parsed.ids,
      freshUntil: parsed.freshUntil,
      staleUntil: parsed.staleUntil,
    };
  }

  async set(snapshot: ItemsCacheSnapshot): Promise<void> {
    await this.redisClient.set(this.cacheKey, JSON.stringify(snapshot));
  }
}
