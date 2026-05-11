# Implementation Tasks: Public API Cache Service

## Overview

This task plan implements the assignment defined in `REQUIREMENTS.md` and the contract defined in `SPEC.md`. The order is dependency-first: establish project foundations, build the upstream and cache layers, expose the HTTP endpoints, then finish with tests, docs, and final review.

## Phase 1: Foundation

## Task 1: Project setup [x]

**Description:** Initialize the TypeScript + Express.js project structure, package scripts, and baseline source/test directories so later tasks have stable file locations and commands.

**Files to create/edit:**
- `package.json`
- `tsconfig.json`
- `.gitignore`
- `src/app.ts`
- `src/server.ts`
- `tests/`

**Acceptance criteria:**
- [ ] The repository has a valid Node.js project definition with scripts for dev, build, start, and test.
- [ ] TypeScript compilation is configured for the planned `src/` structure.
- [ ] Express app bootstrap and server entrypoint files exist.
- [ ] The initial folder layout matches the structure described in `SPEC.md`.

**Test/verification command:**
- `npm run build`

## Task 2: Config/env setup [x]

**Description:** Add configuration loading and environment validation for port, upstream base URL, cache timings, and timeout/retry settings.

**Files to create/edit:**
- `.env.example`
- `src/lib/config.ts`
- `src/lib/errors.ts`
- `README.md`

**Acceptance criteria:**
- [ ] Required environment variables are defined and loaded from environment or local config.
- [ ] Default local port is `8080`.
- [ ] Missing or invalid config values fail fast with a clear startup error.
- [ ] `.env.example` documents every required variable without containing secrets.

**Test/verification command:**
- `npm run build`

## Task 3: HTTP client abstraction [x]

**Description:** Create a reusable HTTP client boundary so upstream requests, timeouts, retries, and tests do not depend directly on a concrete transport implementation.

**Files to create/edit:**
- `src/clients/http.client.ts`
- `src/lib/errors.ts`
- `tests/unit/http.client.test.ts`

**Acceptance criteria:**
- [ ] The codebase has a typed HTTP client interface for `GET` requests.
- [ ] Timeout and retry behavior can be configured through the abstraction.
- [ ] Upstream transport failures are converted into app-level upstream error types.
- [ ] The abstraction is mockable in unit tests.

**Test/verification command:**
- `npm run test -- --run tests/unit/http.client.test.ts`

## Task 4: PokeAPI client [x]

**Description:** Implement the PokeAPI-specific client for list pagination, Pokemon detail retrieval, and species retrieval using the HTTP abstraction.

**Files to create/edit:**
- `src/services/pokeapi.service.ts`
- `src/clients/http.client.ts`
- `src/lib/errors.ts`
- `tests/unit/pokeapi.service.test.ts`

**Acceptance criteria:**
- [ ] The client can fetch paginated list data from PokeAPI.
- [ ] The client can fetch Pokemon detail and species detail by numeric ID.
- [ ] Upstream `404`, timeout, and generic failure cases are mapped to stable internal error types.
- [ ] Third-party response shapes are validated before being used by internal logic.

**Test/verification command:**
- `npm run test -- --run tests/unit/pokeapi.service.test.ts`

## Checkpoint: Foundation

- [ ] `npm run build` succeeds.
- [ ] Foundation tests pass for config and upstream access layers.
- [ ] No task so far requires live PokeAPI access during tests.

## Phase 2: Core Data Flow

## Task 5: Item mapper [x]

**Description:** Convert raw PokeAPI responses into the public DTOs defined in `SPEC.md`, including numeric ID extraction, description normalization, and selected field filtering.

**Files to create/edit:**
- `src/services/items.service.ts`
- `src/schemas/items.schema.ts`
- `src/lib/errors.ts`
- `tests/unit/items.mapper.test.ts`

**Acceptance criteria:**
- [ ] List results are mapped to numeric IDs only.
- [ ] Item detail results are mapped to exactly `id`, `name`, `description`, and `types`.
- [ ] Description text is normalized to a single string or `null`.
- [ ] No raw PokeAPI payload fields leak into the public response model.

**Test/verification command:**
- `npm run test -- --run tests/unit/items.mapper.test.ts`

## Task 6: Cache service with TTL/stale/single-flight [x]

**Description:** Build the in-memory stale-while-revalidate cache for `GET /items`, including fresh/stale windows, background refresh, and single-flight protection for concurrent cache misses.

**Files to create/edit:**
- `src/services/cache.service.ts`
- `src/lib/config.ts`
- `src/lib/errors.ts`
- `tests/unit/cache.service.test.ts`

**Acceptance criteria:**
- [ ] The cache distinguishes fresh, stale, and expired states.
- [ ] Fresh cache returns immediately without refresh.
- [ ] Stale cache returns current data and triggers background refresh.
- [ ] Empty or expired cache uses single-flight refresh so concurrent requests do not start duplicate upstream calls.
- [ ] Failed background refresh preserves stale data when allowed.

**Test/verification command:**
- `npm run test -- --run tests/unit/cache.service.test.ts`

## Task 7: `/items` endpoint [x]

**Description:** Implement `GET /items` with query validation, full-snapshot list retrieval, `limit`, `forceRefresh`, and `X-Cache` response headers.

**Files to create/edit:**
- `src/routes/items.routes.ts`
- `src/controllers/items.controller.ts`
- `src/services/items.service.ts`
- `src/schemas/items.schema.ts`
- `tests/integration/items.routes.test.ts`

**Acceptance criteria:**
- [ ] `GET /items` returns a JSON array of numeric IDs.
- [ ] `limit` is validated and applied after the cached snapshot is available.
- [ ] `forceRefresh=true` triggers a foreground refresh path.
- [ ] `X-Cache` returns `HIT`, `MISS`, or `STALE` according to the spec.
- [ ] Invalid query parameters return a structured `400` error response.

**Test/verification command:**
- `npm run test -- --run tests/integration/items.routes.test.ts`

## Task 8: `/items/:id` endpoint [x]

**Description:** Implement `GET /items/:id` with path validation, detail retrieval, DTO shaping, and correct upstream error mapping.

**Files to create/edit:**
- `src/routes/items.routes.ts`
- `src/controllers/items.controller.ts`
- `src/services/items.service.ts`
- `src/schemas/items.schema.ts`
- `tests/integration/items.routes.test.ts`

**Acceptance criteria:**
- [ ] `GET /items/:id` accepts only positive integer IDs.
- [ ] Successful responses include only `id`, `name`, `description`, and `types`.
- [ ] Invalid IDs return `400`.
- [ ] Missing upstream items return `404`.
- [ ] Upstream timeout and failure cases map to the documented status codes.

**Test/verification command:**
- `npm run test -- --run tests/integration/items.routes.test.ts`

## Task 9: Error middleware [x]

**Description:** Add centralized Express error handling so all endpoint and upstream failures are returned in one consistent JSON error shape.

**Files to create/edit:**
- `src/app.ts`
- `src/lib/errors.ts`
- `src/controllers/items.controller.ts`
- `tests/integration/items.routes.test.ts`

**Acceptance criteria:**
- [ ] All handled API errors return the shared `{ error: { code, message } }` shape.
- [ ] `400`, `404`, `502`, `503`, `504`, and `500` are emitted as specified.
- [ ] Unexpected errors do not leak stack traces or internal details in responses.
- [ ] Error handling works consistently for both endpoints.

**Test/verification command:**
- `npm run test -- --run tests/integration/items.routes.test.ts`

## Checkpoint: Core Features

- [ ] `GET /items` works end-to-end with cache semantics.
- [ ] `GET /items/:id` works end-to-end with filtered response fields.
- [ ] Error responses and cache headers match `SPEC.md`.

## Phase 3: Contract, Tests, and Docs

## Task 10: Swagger/OpenAPI [x]

**Description:** Define the OpenAPI document and serve it through Swagger UI, covering both endpoints, query parameters, headers, and error responses.

**Files to create/edit:**
- `src/docs/openapi.ts`
- `src/app.ts`
- `tests/integration/openapi.test.ts`
- `README.md`

**Acceptance criteria:**
- [ ] OpenAPI includes `GET /items` and `GET /items/:id`.
- [ ] Query params, response schemas, optional `X-Cache` header, and error responses are documented.
- [ ] Swagger UI is reachable from the running app.
- [ ] The documented contract matches `SPEC.md`.

**Test/verification command:**
- `npm run test -- --run tests/integration/openapi.test.ts`

## Task 11: Tests [x]

**Description:** Complete the automated test suite across unit and integration layers so the required behaviors in `REQUIREMENTS.md` and `SPEC.md` are covered without real external API calls.

**Files to create/edit:**
- `tests/unit/http.client.test.ts`
- `tests/unit/pokeapi.service.test.ts`
- `tests/unit/items.mapper.test.ts`
- `tests/unit/cache.service.test.ts`
- `tests/integration/items.routes.test.ts`
- `tests/integration/openapi.test.ts`
- Test fixtures under `tests/fixtures/`

**Acceptance criteria:**
- [ ] Tests cover successful list fetching, pagination, cache hit, cache miss, stale refresh, and cache failure handling.
- [ ] Tests cover successful item detail fetching, invalid ID, not found, timeout, and upstream failure behavior.
- [ ] Tests cover `limit`, `forceRefresh`, and `X-Cache` semantics.
- [ ] No automated test depends on real PokeAPI availability.

**Test/verification command:**
- `npm run test -- --coverage`

## Task 12: README.md [x]

**Description:** Write the project README for local setup, execution, testing, OpenAPI access, assumptions, and required AI usage disclosure.

**Files to create/edit:**
- `README.md`
- `.env.example`

**Acceptance criteria:**
- [ ] README explains the project purpose, chosen stack, and chosen public API.
- [ ] README documents install, configuration, run, test, and Swagger/OpenAPI access steps.
- [ ] README notes that PokeAPI does not require authentication, if still true.
- [ ] README includes the required `AI Usage` section with all assignment answers.

**Test/verification command:**
- `npm run build`

## Task 13: ARCHITECTURE.md [x]

**Description:** Document the technical design, module structure, request/data flow, cache strategy, failure handling, scaling limitations, monitoring ideas, and future improvements.

**Files to create/edit:**
- `ARCHITECTURE.md`
- `SPEC.md`

**Acceptance criteria:**
- [ ] Architecture document explains the application structure and request flow for both endpoints.
- [ ] Architecture document explains stale-while-revalidate behavior, refresh failure handling, and single-flight cache protection.
- [ ] Architecture document covers multi-instance limitations and what would change in production.
- [ ] Architecture document captures monitoring ideas and improvements with more time.

**Test/verification command:**
- `npm run build`

## Task 14: Final review

**Description:** Perform a submission-quality review against the assignment requirements, the spec, and the follow-up interview expectations.

**Files to create/edit:**
- `REQUIREMENTS.md`
- `SPEC.md`
- `TASKS.md`
- `README.md`
- `ARCHITECTURE.md`
- Source and test files as needed for final fixes

**Acceptance criteria:**
- [ ] All tasks are complete and the app is runnable locally.
- [ ] OpenAPI, tests, README, ARCHITECTURE, and `.env.example` are present and aligned.
- [ ] The implementation matches `REQUIREMENTS.md` and `SPEC.md`.
- [ ] The repository is in a state suitable for interview walkthrough and submission.

**Test/verification command:**
- `npm run build && npm run test -- --coverage`

## Risks and sequencing notes

- The highest-risk tasks are Task 4 and Task 6 because upstream validation and cache concurrency shape most later behavior.
- Task 7 and Task 8 should not start until Task 5 and Task 6 are stable, because endpoint correctness depends on mapping and cache semantics.
- Task 10 can begin after the endpoint contracts are implemented, but before final documentation.
- Task 12 and Task 13 are best written after core behavior is tested, so the docs describe the actual system rather than an intention.
