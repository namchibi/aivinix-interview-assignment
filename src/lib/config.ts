import { ValidationError } from './errors.js';

export type AppConfig = {
  port: number;
  pokeApiBaseUrl: string;
  itemsCacheTtlMs: number;
  itemsCacheStaleMs: number;
  itemDetailsTtlMs: number;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  upstreamTimeoutMs: number;
  upstreamRetryCount: number;
  redisUrl: string;
  redisItemsCacheKey: string;
  mysqlHost: string;
  mysqlPort: number;
  mysqlUser: string;
  mysqlPassword: string;
  mysqlDatabase: string;
};

function parsePositiveInteger(value: string | undefined, fallback: number, key: string): number {
  const raw = value ?? String(fallback);
  const parsed = Number.parseInt(raw, 10);

  if (!Number.isFinite(parsed) || parsed <= 0 || String(parsed) !== raw) {
    throw new ValidationError('INVALID_CONFIG', `${key} must be a positive integer.`);
  }

  return parsed;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const pokeApiBaseUrl = env.POKEAPI_BASE_URL ?? 'https://pokeapi.co/api/v2';

  if (!pokeApiBaseUrl) {
    throw new ValidationError('INVALID_CONFIG', 'POKEAPI_BASE_URL must be configured.');
  }

  return {
    port: parsePositiveInteger(env.PORT, 8080, 'PORT'),
    pokeApiBaseUrl,
    itemsCacheTtlMs: parsePositiveInteger(env.ITEMS_CACHE_TTL_MS, 60_000, 'ITEMS_CACHE_TTL_MS'),
    itemsCacheStaleMs: parsePositiveInteger(
      env.ITEMS_CACHE_STALE_MS,
      300_000,
      'ITEMS_CACHE_STALE_MS',
    ),
    itemDetailsTtlMs: parsePositiveInteger(
      env.ITEM_DETAILS_TTL_MS,
      3_600_000,
      'ITEM_DETAILS_TTL_MS',
    ),
    rateLimitWindowMs: parsePositiveInteger(
      env.RATE_LIMIT_WINDOW_MS,
      60_000,
      'RATE_LIMIT_WINDOW_MS',
    ),
    rateLimitMaxRequests: parsePositiveInteger(
      env.RATE_LIMIT_MAX_REQUESTS,
      60,
      'RATE_LIMIT_MAX_REQUESTS',
    ),
    upstreamTimeoutMs: parsePositiveInteger(
      env.UPSTREAM_TIMEOUT_MS,
      5_000,
      'UPSTREAM_TIMEOUT_MS',
    ),
    upstreamRetryCount: parsePositiveInteger(
      env.UPSTREAM_RETRY_COUNT,
      2,
      'UPSTREAM_RETRY_COUNT',
    ),
    redisUrl: env.REDIS_URL ?? 'redis://127.0.0.1:6379',
    redisItemsCacheKey: env.REDIS_ITEMS_CACHE_KEY ?? 'aivinix:items:list:v1',
    mysqlHost: env.MYSQL_HOST ?? '127.0.0.1',
    mysqlPort: parsePositiveInteger(env.MYSQL_PORT, 3306, 'MYSQL_PORT'),
    mysqlUser: env.MYSQL_USER ?? 'aivinix',
    mysqlPassword: env.MYSQL_PASSWORD ?? 'aivinix',
    mysqlDatabase: env.MYSQL_DATABASE ?? 'aivinix',
  };
}
