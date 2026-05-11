# Spec: Public API Cache Service

## Assumptions

1. The service is a backend-only HTTP API, not a frontend application.
2. The runtime target is Node.js with TypeScript and Express.js.
3. The package manager may be `npm` unless changed later; commands below use `npm`.
4. The service listens on port `8080` locally.
5. PokeAPI will be the only upstream data source for this assignment.
6. `GET /items` returns Pokemon numeric IDs derived from PokeAPI list pagination results.
7. `GET /items/:id` supports numeric IDs only; non-numeric IDs are treated as invalid input.
8. `description` will be sourced from Pokemon species text, not the base Pokemon endpoint, because the selected response fields include a human-readable description.
9. Unit tests and route-level integration tests must not make real PokeAPI calls; upstream behavior will be simulated with mocked or fake HTTP clients.

## Objective

Build a small HTTP API service for the AiVinix assignment that fetches Pokemon data from PokeAPI, caches the `GET /items` list in memory with a stale-while-revalidate strategy, and exposes documented, testable Express endpoints.

The service is intended to demonstrate:

- Correct API design and response shaping.
- Clear cache reasoning and operational tradeoffs.
- Graceful handling of upstream failures and timeouts.
- Strong test isolation from the real external API.
- Documentation quality suitable for submission and follow-up interview discussion.

## Tech Stack

- Language: TypeScript
- HTTP framework: Express.js
- External API: PokeAPI
- Cache strategy: In-memory stale-while-revalidate
- Testing: Vitest + Supertest
- API documentation: OpenAPI served via Swagger UI
- Local port: `8080`

## Commands

Planned commands for the repository:

- Install: `npm install`
- Dev: `npm run dev`
- Build: `npm run build`
- Start: `npm run start`
- Test: `npm run test`
- Test once: `npm run test -- --run`
- Coverage: `npm run test -- --coverage`
- Lint: `npm run lint`

## Project Structure

Planned structure:

```txt
src/
  app.ts                 Express app assembly
  server.ts              HTTP bootstrap on port 8080
  routes/
    items.routes.ts      Route definitions for /items endpoints
  controllers/
    items.controller.ts  Request/response orchestration
  services/
    items.service.ts     Business logic for list/detail retrieval
    pokeapi.service.ts   Upstream PokeAPI access
    cache.service.ts     In-memory SWR cache behavior
  clients/
    http.client.ts       HTTP client abstraction
  schemas/
    items.schema.ts      Request/response schema definitions
  lib/
    errors.ts            App error types and mapping helpers
    config.ts            Environment configuration
    logger.ts            Logging interface
  docs/
    openapi.ts           OpenAPI document generation or definition
tests/
  unit/
    cache.service.test.ts
    items.service.test.ts
    pokeapi.service.test.ts
  integration/
    items.routes.test.ts
README.md
ARCHITECTURE.md
REQUIREMENTS.md
SPEC.md
.env.example
```

## Code Style

Conventions:

- Use strict TypeScript types; avoid `any`.
- Keep route handlers thin and move logic into services.
- Use explicit DTO shaping for API responses.
- Prefer small single-purpose modules over large utility files.
- Name files by responsibility, not by framework pattern alone.
- Return JSON responses consistently.

Style example:

```ts
type ItemDetail = {
  id: number;
  name: string;
  description: string | null;
  types: string[];
};

async function getItemDetail(id: number): Promise<ItemDetail> {
  return itemsService.getItemDetail(id);
}
```

## API Contract

### Naming and contract rules

- Response bodies use JSON only.
- Response field names use `camelCase`.
- Error responses use one shared shape across all endpoints.
- Only documented query parameters are supported.
- `X-Cache` is an informational response header and is not required for correctness by clients.

### `GET /items`

Purpose:
Return an array of Pokemon numeric IDs.

Query parameters:

- `limit` optional positive integer
  - Caps the number of IDs returned from the cached full snapshot.
  - If omitted, the endpoint returns the full cached list.
- `forceRefresh` optional boolean
  - Accepted values: `true` or `false`
  - Default: `false`
  - When `true`, bypasses fresh and stale cached data and triggers a foreground refresh before responding.
  - If refresh fails and no usable cached value exists, the request fails.

Response:

- Status `200 OK`
- Body is a JSON array of numbers
- Header `Content-Type: application/json`
- Optional header `X-Cache: HIT | MISS | STALE`

Example:

```json
[1, 2, 3, 4, 5]
```

Behavior:

- Fetch from PokeAPI list endpoint(s) when cache is cold or explicitly refreshed by internal logic.
- Handle PokeAPI pagination until the complete required result set is collected for the cache snapshot.
- Extract IDs from each item URL returned by PokeAPI.
- Serve cached data on repeated requests without calling PokeAPI each time.
- If cached data is fresh, return it immediately.
- If cached data is stale but present, return stale data immediately and trigger background refresh.
- If cached data is missing and refresh is already in progress, wait on the in-flight refresh instead of starting another upstream fetch.
- `X-Cache: HIT` means a fresh cached value was returned.
- `X-Cache: STALE` means a stale cached value was returned while revalidation is happening or pending.
- `X-Cache: MISS` means the response depended on a foreground refresh because no usable cache value was available, or because `forceRefresh=true` required a refresh before responding.

### `GET /items/:id`

Purpose:
Return selected fields only for a single Pokemon.

Path parameters:

- `id`: required integer greater than zero

Response:

- Status `200 OK`
- Body is a JSON object with exactly these fields:
- Header `Content-Type: application/json`

Schema:

```json
{
  "id": 25,
  "name": "pikachu",
  "description": "When several of these Pokemon gather, their electricity could build and cause lightning storms.",
  "types": ["electric"]
}
```

Field definitions:

- `id`: integer greater than zero
- `name`: non-empty string
- `description`: string or `null`
- `types`: array of non-empty strings, may be empty only if upstream data is missing expected type values after validation fallback

Example:

```json
{
  "id": 25,
  "name": "pikachu",
  "description": "When several of these Pokemon gather, their electricity could build and cause lightning storms.",
  "types": ["electric"]
}
```

Field rules:

- `id` comes from the Pokemon resource identifier.
- `name` comes from the Pokemon resource.
- `description` comes from the species flavor text, normalized to a single string when available.
- `types` is an array of type names from the Pokemon resource.
- No extra upstream fields are exposed.
- `GET /items/:id` does not support `forceRefresh`.
- `GET /items/:id` does not use the list cache; `X-Cache` is omitted unless the implementation later adds a separate detail cache. For this assignment, omit the header on this endpoint.

## Error Responses

All error responses return JSON.

Common shape:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable summary"
  }
}
```

Schema rules:

- `error.code` is machine-readable and stable.
- `error.message` is human-readable.
- No stack traces or internal implementation details are exposed.

Planned error cases:

- `400 Bad Request`
  - When `id` is missing, non-numeric, zero, or negative.
  - Error code: `INVALID_ITEM_ID`

- `404 Not Found`
  - When the Pokemon does not exist upstream.
  - Error code: `ITEM_NOT_FOUND`

- `504 Gateway Timeout`
  - When PokeAPI does not respond before the configured timeout budget.
  - Error code: `UPSTREAM_TIMEOUT`

- `502 Bad Gateway`
  - When PokeAPI returns an upstream error or malformed data needed by this service.
  - Error code: `UPSTREAM_ERROR`

- `503 Service Unavailable`
  - When `GET /items` has no usable cached value and the refresh attempt fails.
  - Error code: `CACHE_UNAVAILABLE`

- `500 Internal Server Error`
  - For unexpected unhandled failures in the service.
  - Error code: `INTERNAL_ERROR`

Status code summary:

- Invalid ID: `400 Bad Request`
- Not found: `404 Not Found`
- External API failure: `502 Bad Gateway`
- External API timeout: `504 Gateway Timeout`
- Internal error: `500 Internal Server Error`

Example error response:

```json
{
  "error": {
    "code": "INVALID_ITEM_ID",
    "message": "Path parameter 'id' must be a positive integer."
  }
}
```

## Cache Behavior

Cache scope:

- `GET /items` only.
- `GET /items/:id` is fetched on demand and not included in the in-memory list cache for this spec.

Cache model:

- Single-process in-memory cache entry containing:
  - cached list of IDs
  - freshness timestamp
  - stale-until timestamp
  - refresh-in-flight promise or lock state
  - last refresh error metadata

Freshness states:

- Fresh: return cache immediately, no refresh needed.
- Stale-but-usable: return cache immediately and refresh in background.
- Expired-and-unusable: if no usable value exists, request must depend on foreground refresh result.

Refresh outcomes:

- Successful refresh replaces cached IDs and resets freshness windows.
- Failed background refresh preserves stale data if a stale value still exists.
- Failed foreground refresh returns an error only when there is no usable cached value to serve.

## How Stale Cache Works

Stale-while-revalidate behavior for `GET /items`:

1. First request on empty cache triggers synchronous population from PokeAPI.
2. Later requests during the fresh window return cached IDs immediately.
3. After the fresh window ends, requests still receive the cached IDs if the stale window has not expired.
4. The first request that encounters stale data starts a background refresh.
5. Other requests during that refresh continue receiving the same stale data instead of blocking.
6. If the background refresh succeeds, subsequent requests receive the updated cache.
7. If the background refresh fails, stale data remains available until the stale window expires.
8. Once the cache is beyond the stale window, the next request must wait for a successful refresh or receive a service-unavailable error if refresh fails.

## Cache Stampede Prevention

Strategy:

- Use a single in-flight refresh promise or equivalent lock per cache key.
- Only one upstream refresh for `GET /items` may run at a time inside the process.
- If cache is empty and a refresh is already running, concurrent requests await the same promise.
- If cache is stale and a refresh is already running, concurrent requests return stale data and do not start new refreshes.

Non-goals for this assignment:

- Multi-instance distributed locking is not implemented in this spec because the chosen cache is in-memory and process-local.
- Cross-instance stampede prevention will be documented in `ARCHITECTURE.md` as future production work.

## Pagination Strategy

Upstream assumption:

- PokeAPI list results are paginated and provide a `next` link.

Strategy:

- Start from the configured PokeAPI list endpoint.
- Follow pagination until all pages needed for the current snapshot are consumed.
- Extract numeric IDs from each result URL.
- Preserve deterministic ordering from PokeAPI page order.
- Build the full cached snapshot from the complete pagination pass.
- Apply `limit` only after the full snapshot is available locally; do not stop upstream pagination early based on `limit`.

Rationale:

- The assignment requires the cache to account for future new records.
- A complete refresh snapshot ensures newly added upstream items are eventually discovered during scheduled or on-demand refresh.

## Timeout/Retry Strategy

Timeout policy:

- Apply a request timeout to every upstream PokeAPI call.
- Timeout budget is configuration-driven.
- Timeout failure maps to `504 Gateway Timeout` when no usable fallback exists.

Retry policy:

- Retry a small fixed number of times for transient network failures and timeouts only.
- Do not retry `404` responses.
- Do not retry clearly invalid client-side request construction errors.
- Use short exponential backoff between retries.

Interaction with cache:

- Background refresh retries happen within the same refresh attempt budget.
- If all retries fail during background refresh, continue serving stale cache when available.
- If all retries fail during cold start or expired cache refresh, return a service error because no safe cached fallback exists.

## Testing Strategy

Frameworks:

- Vitest for unit and service-level tests
- Supertest for HTTP integration tests against the Express app

Test isolation:

- No unit test makes real PokeAPI calls.
- Route and service tests use mocked or fake HTTP client responses.
- Test fixtures cover both Pokemon resource and species resource payloads.

Test levels:

- Unit tests for cache state transitions, upstream mapping, retry behavior, timeout handling, and error mapping
- Integration tests for route contracts, status codes, response bodies, and JSON error format

## Test Plan

Minimum planned coverage:

- `GET /items` returns an array of numeric IDs on success.
- `GET /items` applies `limit` correctly after reading the cached snapshot.
- `GET /items` rejects invalid `limit` values with `400`.
- `GET /items` accepts `forceRefresh=true` and performs a foreground refresh.
- `GET /items` handles paginated upstream responses across multiple pages.
- `GET /items` serves cached data on cache hit without refetching.
- `GET /items` performs foreground fetch on cache miss.
- `GET /items` returns stale data during stale window and triggers background refresh.
- `GET /items` preserves stale data when background refresh fails.
- `GET /items` blocks on a single shared refresh when cache is empty and concurrent requests arrive.
- `GET /items` returns service error when cache is empty and refresh ultimately fails.
- `GET /items` returns the correct `X-Cache` header for hit, miss, and stale responses.
- `GET /items/:id` returns only `id`, `name`, `description`, and `types`.
- `GET /items/:id` rejects invalid IDs with `400`.
- `GET /items/:id` returns `404` when upstream item is missing.
- `GET /items/:id` returns timeout or upstream failure responses with mapped status codes.
- OpenAPI endpoint or Swagger UI route is reachable.

Coverage intent:

- Focus on behavior, not internal implementation details.
- Verify both success paths and failure recovery paths required by the assignment.

## Documentation Plan

### `README.md`

Must document:

- Project purpose and assignment scope
- Chosen stack: TypeScript + Express.js
- Chosen external API: PokeAPI
- How to install dependencies
- How to configure environment variables
- How to run locally on port `8080`
- How to run tests
- How to access Swagger UI / OpenAPI docs
- Assumptions and tradeoffs
- AI Usage section required by the assignment
- Note that the public API does not require authentication, if that remains true for PokeAPI

### `ARCHITECTURE.md`

Must document:

- Overall module structure
- Request flow for `GET /items`
- Request flow for `GET /items/:id`
- Response shaping from PokeAPI resources into local DTOs
- In-memory stale-while-revalidate cache design
- Fresh, stale, and expired cache states
- Cache stampede prevention via in-flight refresh deduplication
- How new upstream Pokemon are discovered through full pagination refresh
- Timeout and retry behavior
- Failure handling with and without stale fallback
- Limitations of single-instance in-memory cache
- What would change for multi-instance deployment
- Monitoring ideas for production
- Improvements with more time

## Boundaries

- Always: Keep the API limited to the specified endpoints and response fields, validate `id` input, avoid real external API calls in unit tests, document all non-obvious behaviors in README/ARCHITECTURE/OpenAPI.
- Ask first: Adding persistence, expanding response fields, introducing cross-instance cache infrastructure, changing endpoint semantics, adding non-requested features.
- Never: Implement bonus features as required scope, expose raw PokeAPI payloads, commit secrets, couple tests to live upstream availability, skip error documentation.

## Success Criteria

- `SPEC.md` clearly defines the behavior of `GET /items` and `GET /items/:id`.
- The spec fixes the exact response shape for item detail responses.
- The spec defines cache freshness, staleness, refresh, and failure behavior.
- The spec defines how pagination is handled for PokeAPI list ingestion.
- The spec defines timeout and retry behavior at the upstream boundary.
- The spec defines how cache stampede is prevented in a single-process in-memory design.
- The spec defines the minimum automated test coverage.
- The spec defines the documentation obligations for `README.md` and `ARCHITECTURE.md`.
- No implementation code is introduced at this phase.

## Open Questions

- None at the moment based on the decisions already provided.
