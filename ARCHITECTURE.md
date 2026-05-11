# Architecture

## 1. Overall Application Structure

The service is a small Express.js API with separate modules for HTTP routing, business logic, upstream integration, Redis-backed list caching, MySQL-backed detail persistence, and OpenAPI documentation.

Current module layout:

```txt
src/
  app.ts
  bootstrap.ts
  server.ts
  routes/
  controllers/
  services/
  clients/
  schemas/
  lib/
  docs/
tests/
  unit/
  integration/
scripts/
docker-compose.yml
Dockerfile
```

Responsibility split:

- `app.ts` assembles the Express app and wires dependencies
- `bootstrap.ts` creates production infrastructure dependencies for Redis and MySQL
- `server.ts` loads env, bootstraps the app, and starts the HTTP server
- `services/cache.service.ts` implements stale-while-revalidate behavior
- `services/redis-items-cache.store.ts` stores list cache snapshots in Redis
- `services/mysql-item-details.repository.ts` persists item detail snapshots in MySQL
- `services/pokeapi.service.ts` handles upstream PokeAPI access and response validation
- `services/items.service.ts` coordinates list refresh, item detail lookup, and read-through persistence

## 2. Data Flow

### `GET /items`

1. The route validates `limit` and `forceRefresh`.
2. The controller calls the items service.
3. The cache service reads the current snapshot from Redis.
4. If the snapshot is fresh, the API returns it immediately with `X-Cache: HIT`.
5. If the snapshot is stale, the API returns it immediately with `X-Cache: STALE` and starts a background refresh.
6. If the snapshot is missing or expired, the cache service performs a foreground refresh.
7. The refresh walks paginated PokeAPI list responses, extracts numeric IDs, and stores the new snapshot in Redis.
8. The final response is returned as a JSON array of numbers.

### `GET /items/:id`

1. The route validates the numeric `id`.
2. The items service checks MySQL for a stored item detail snapshot.
3. If the stored snapshot is still fresh, the API returns it directly.
4. Otherwise, the service fetches Pokemon detail and species detail from PokeAPI.
5. The response is reduced to `id`, `name`, `description`, and `types`.
6. The shaped snapshot is upserted into MySQL for future reads.
7. The API returns the shaped DTO.

## 3. Caching Strategy

Two storage layers are used for different purposes:

- Redis stores the `GET /items` list snapshot and its freshness metadata
- MySQL stores selected item detail snapshots for `GET /items/:id`

Why this split:

- Redis is a natural fit for the list cache because reads are frequent and the whole list snapshot is small enough to store as one value
- MySQL gives the detail endpoint durable storage and a normalized place to inspect or extend persisted item data later

## 4. Cache Expiration / Refresh

The list cache uses stale-while-revalidate with three states:

- Fresh: return immediately
- Stale: return immediately and refresh in background
- Expired: refresh in foreground before responding

Refresh rules:

- Empty cache performs a foreground refresh
- Fresh snapshot returns `HIT`
- Stale snapshot returns `STALE` and schedules refresh
- Expired snapshot blocks on refresh and returns `MISS`

If refresh fails:

- stale Redis data remains usable until the stale window expires
- if no usable list snapshot exists, the API returns `503 CACHE_UNAVAILABLE`

Item detail snapshots in MySQL use a simpler TTL model:

- fresh row: return directly
- stale or missing row: fetch upstream and upsert the new row
- if refresh fails but a stale row exists, the service currently falls back to the stored row instead of failing the request
- if MySQL read or write fails but the upstream fetch succeeds, the API still returns the fresh upstream response and treats persistence as a best-effort optimization

## 5. How New Records Are Discovered

New upstream records are discovered by full list refresh. The service never caches only the limited subset requested by a caller.

Flow:

1. Fetch the full paginated upstream list
2. Extract every Pokemon ID
3. Write the complete list to Redis
4. Apply `limit` only when shaping the response

This ensures a small `limit` from one caller does not prevent future records from entering the cached snapshot.

## 6. External API Failure Handling

Failures are translated into stable API errors:

- invalid query or path input -> `400`
- missing upstream item -> `404 ITEM_NOT_FOUND`
- upstream timeout -> `504 UPSTREAM_TIMEOUT`
- upstream malformed data or generic failure -> `502 UPSTREAM_ERROR`
- unusable list cache on refresh failure -> `503 CACHE_UNAVAILABLE`
- unexpected internal error -> `500 INTERNAL_ERROR`

Internal stack traces are not exposed in API responses.

## 7. Simultaneous Requests When Cache Is Empty

Within one app process, the list cache uses a shared in-flight refresh promise.

Behavior:

- the first request starts the refresh
- concurrent requests reuse that same promise
- duplicate upstream refreshes are avoided

This protects the upstream API from a small cache stampede in the common single-instance case.

## 8. Multi-Instance Changes

Compared with the original in-memory approach, the current design is closer to multi-instance readiness because Redis already externalizes list cache state and MySQL already externalizes item detail persistence.

What would still need to change for full multi-instance behavior:

- replace process-local single-flight with a distributed Redis lock or leader-refresh strategy
- add retry/backoff around lock acquisition and refresh ownership
- add connection pool tuning and service-level observability for Redis/MySQL
- decide whether detail refresh fallback should expose stale metadata explicitly

## 9. Production Monitoring

Minimum production monitoring:

- request count, latency, and error rate by route
- upstream PokeAPI latency and failure rate
- Redis cache hit, stale, and miss counts
- MySQL query latency and error rate
- refresh duration and refresh failures
- connection health for Redis and MySQL
- structured logs with request correlation

Useful alerts:

- sustained spikes in `502`, `503`, or `504`
- repeated Redis connectivity failures
- repeated MySQL connectivity or query failures
- unusual refresh durations or repeated refresh failures

## 10. Improvements With More Time

- add distributed locking for cross-instance list refresh
- add migrations instead of bootstrap-time `CREATE TABLE IF NOT EXISTS`
- add graceful shutdown for HTTP server and infrastructure clients
- add structured logging and metrics
- add CI automation that runs Docker-backed integration tests
- add stronger schema validation for upstream responses
- add retry backoff and circuit-breaking for upstream instability

## Key Tradeoffs

- Redis + MySQL is more production-shaped than in-memory caching, but it is more operationally complex
- Detail persistence improves repeat-read performance, but adds staleness tradeoffs that must be explained clearly
- Full-snapshot list refresh is robust for discovery of new records, but more expensive than partial fetching
- Keeping the public API small still matters; most complexity should stay behind the service boundary
