# AiVinix Interview Assignment

This project is a TypeScript + Express.js API service for the AiVinix interview assignment. It fetches Pokemon data from PokeAPI, uses Redis for the `GET /items` list cache with a stale-while-revalidate strategy, persists item detail snapshots in MySQL, and ships with Docker-based local infrastructure.

Implemented API surface:

- `GET /items`
- `GET /items/:id`
- OpenAPI JSON at `/openapi.json`
- Swagger UI at `/api-docs`
- Health check at `/health`

## Selected Public API

The selected public API is PokeAPI: https://pokeapi.co/

PokeAPI does not require authentication for the endpoints used here, so no API key or token is required for local development.

## Install Dependencies

```bash
npm install
```

## Configure Environment Variables

Create a local `.env` file from `.env.example`.

```bash
cp .env.example .env
```

PowerShell:

```powershell
Copy-Item .env.example .env
```

Current environment variables:

- `PORT` local HTTP port, default `8080`
- `POKEAPI_BASE_URL` upstream API base URL
- `ITEMS_CACHE_TTL_MS` fresh Redis cache window in milliseconds
- `ITEMS_CACHE_STALE_MS` stale Redis cache window in milliseconds
- `ITEM_DETAILS_TTL_MS` MySQL-backed item detail freshness window in milliseconds
- `UPSTREAM_TIMEOUT_MS` upstream request timeout in milliseconds
- `UPSTREAM_RETRY_COUNT` retry count for transient upstream failures
- `REDIS_URL` Redis connection string
- `REDIS_ITEMS_CACHE_KEY` Redis key used for the list snapshot
- `MYSQL_HOST` MySQL host
- `MYSQL_PORT` MySQL port
- `MYSQL_USER` MySQL user
- `MYSQL_PASSWORD` MySQL password
- `MYSQL_DATABASE` MySQL database name

## Run The App

Run the infrastructure first:

```bash
docker compose up -d mysql redis
```

Then start the API:

```bash
npm run dev
```

Or run the full stack in Docker:

```bash
docker compose up --build
```

The application runs locally on `http://localhost:8080`.

## Run Tests

Run the default unit and route-level integration suite:

```bash
npm test
```

Run type-checking:

```bash
npm run build
```

Run the Docker-backed integration tests against real MySQL and Redis:

```bash
npm run test:integration:docker
```

Note: the Docker-backed tests still mock the external API. They require the Docker daemon to be running locally.

## Access Swagger/OpenAPI Docs

- Swagger UI: `http://localhost:8080/api-docs`
- OpenAPI JSON: `http://localhost:8080/openapi.json`

## Assumptions

- The service is backend-only and does not include a frontend UI.
- `GET /items` returns Pokemon numeric IDs extracted from paginated PokeAPI list results.
- `GET /items/:id` uses numeric IDs only.
- `description` is sourced from Pokemon species flavor text rather than the base Pokemon endpoint.
- Redis is used for the list snapshot because it fits the cache semantics and local Docker workflow well.
- MySQL is used as a durable read-through store for item detail snapshots.
- If MySQL is unavailable for a detail read or write but the upstream API succeeds, the service still returns the fresh upstream response.
- Tests must not make real PokeAPI calls.

## Commands

| Command | Purpose |
|---------|---------|
| `npm install` | Install dependencies |
| `npm run dev` | Start development server |
| `npm run start` | Start the app |
| `npm run build` | Run TypeScript type-checking |
| `npm test` | Run the default test suite |
| `npm run test:integration:docker` | Run Docker-backed integration tests |
| `docker compose up -d mysql redis` | Start local infrastructure only |
| `docker compose up --build` | Start the full stack in Docker |

## AI Usage

### Were AI tools used?

Yes.

### Which AI tool was used?

OpenAI Codex via this workspace.

### Which parts did AI help with?

- Requirement extraction into `REQUIREMENTS.md`
- Specification drafting in `SPEC.md`
- Task planning in `TASKS.md`
- Initial project scaffolding
- Redis/MySQL architecture migration
- Test and documentation drafting

### Which parts were manually reviewed or modified?

- Cache strategy and persistence boundaries
- Error handling behavior
- Docker setup and test execution flow
- Generated code and documentation were reviewed and corrected as needed

### Which part of the code is the most confident area?

The `GET /items` cache behavior is the most confident area because it is covered by focused unit tests and route-level integration tests, plus Docker-backed integration coverage for the Redis adapter path.

### Which part of the code is the least confident area?

The least confident area is the operational side of the Docker-backed integration flow on machines with different Docker Desktop and local networking setups, because that depends on each developer environment rather than only application logic.

### Disclosure

AI assistance was used as a drafting and implementation aid, but the design decisions and final repository contents should still be reviewed carefully before submission.
