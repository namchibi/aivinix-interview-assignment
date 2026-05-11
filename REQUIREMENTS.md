# REQUIREMENTS

Authoritative source: [AiVinix interview assignment README](https://github.com/AiVinix/aivinix-interview-assignment#readme), accessed 2026-05-10.

Scope note: This document extracts explicit requirements only. Optional senior-level bonus items and clearly labeled suggestions are not treated as required.

## Functional Requirements
Source: [Overview](https://github.com/AiVinix/aivinix-interview-assignment#overview), [Technology Requirements](https://github.com/AiVinix/aivinix-interview-assignment#technology-requirements), [Required Endpoints](https://github.com/AiVinix/aivinix-interview-assignment#required-endpoints)

- Build a small API service that fetches data from a public external API, caches selected data, and exposes clean API endpoints.
- Use a public API from the provided examples or another public API with similar characteristics.
- The chosen external API must return a list of items and support fetching details for a single item.
- Use a JavaScript or TypeScript-based stack from the allowed options in the assignment.
- Framework choice is flexible within the JavaScript/TypeScript base; listed options are Express.js, NestJS, and NextJS.
- A database is optional unless the chosen caching strategy requires one.
- Provide `GET /items`.
- `GET /items` must return an array of item IDs.
- `GET /items` must fetch item data from the selected external API.
- If the external API is paginated, `GET /items` must handle pagination.
- `GET /items` must not call the external API on every request.
- `GET /items` must use caching to reduce latency for repeated calls.
- `GET /items` caching must account for the possibility that new items may be added to the external API in the future.
- Provide `GET /items/:id`.
- `GET /items/:id` must return selected details for a single item.
- `GET /items/:id` must return only selected fields, not the entire external API response.
- `GET /items/:id` must return a proper error response if the item does not exist.
- `GET /items/:id` must handle external API failure or timeout gracefully.

## Caching Requirements
Source: [Caching Requirements](https://github.com/AiVinix/aivinix-interview-assignment#caching-requirements)

- Implement caching for `GET /items`.
- The caching design must consider cache hit behavior.
- The caching design must consider cache miss behavior.
- The caching design must consider cache expiration or refresh.
- The caching design must consider how new external records are eventually discovered.
- The caching design must consider what happens if the external API fails during refresh.
- The caching design must consider what happens if multiple requests hit the endpoint while the cache is empty.
- Any reasonable caching approach is allowed, including in-memory cache, file-based cache, Redis, database-backed cache, or another reasonable approach.

## Error Handling Requirements
Source: [Error Handling Requirements](https://github.com/AiVinix/aivinix-interview-assignment#error-handling-requirements)

- Handle common failure cases gracefully.
- The assignment explicitly names these minimum failure cases to handle:
- External API timeout.
- External API returns an error.
- Invalid item ID.
- Item not found.
- Cache refresh failure.
- Unexpected internal error.
- Use appropriate HTTP status codes where possible.

## OpenAPI Requirements
Source: [OpenAPI / Swagger](https://github.com/AiVinix/aivinix-interview-assignment#openapi--swagger)

- Provide API documentation using OpenAPI or Swagger.
- The API documentation must include `GET /items`.
- The API documentation must include `GET /items/:id`.
- The API documentation must include request parameters.
- The API documentation must include example responses.
- The API documentation must include error responses.
- The OpenAPI or Swagger documentation may be served from the application or provided as a separate OpenAPI file.

## Testing Requirements
Source: [Testing Requirements](https://github.com/AiVinix/aivinix-interview-assignment#testing-requirements)

- Include automated tests.
- At minimum, tests must cover successful list fetching.
- At minimum, tests must cover pagination handling, if applicable.
- At minimum, tests must cover cache hit behavior.
- At minimum, tests must cover cache miss behavior.
- At minimum, tests must cover successful item detail fetching.
- At minimum, tests must cover item not found behavior.
- At minimum, tests must cover external API failure behavior.
- Tests must not depend on calling the real external API every time.
- Mocking, fake clients, or test fixtures are acceptable ways to satisfy the non-real-API testing requirement.

## Security Requirements
Source: [Security Requirements](https://github.com/AiVinix/aivinix-interview-assignment#security-requirements)

- Do not commit API keys, tokens, or secrets.
- Use environment variables or a local config file for secrets.
- Include an example config file such as `.env.example`.
- If the selected public API does not require authentication, mention that in `README.md`.

## Documentation Requirements
Source: [Required Documentation](https://github.com/AiVinix/aivinix-interview-assignment#required-documentation), [AI Usage Section](https://github.com/AiVinix/aivinix-interview-assignment#ai-usage-section)

- Include `README.md` in the repository.
- `README.md` must explain what the project does.
- `README.md` must explain which public API was selected.
- `README.md` must explain how to install dependencies.
- `README.md` must explain how to configure environment variables.
- `README.md` must explain how to run the application.
- `README.md` must explain how to run tests.
- `README.md` must explain how to access Swagger or OpenAPI documentation.
- `README.md` must explain any assumptions made.
- Include `ARCHITECTURE.md` in the repository.
- `ARCHITECTURE.md` must explain technical decisions.
- `ARCHITECTURE.md` must include the overall application structure.
- `ARCHITECTURE.md` must include the data flow from the external API to the API response.
- `ARCHITECTURE.md` must include the caching strategy.
- `ARCHITECTURE.md` must include the cache expiration or refresh strategy.
- `ARCHITECTURE.md` must include how new external records are discovered.
- `ARCHITECTURE.md` must include how external API failures are handled.
- `ARCHITECTURE.md` must include how simultaneous requests are handled when the cache is empty.
- `ARCHITECTURE.md` must include what changes would be needed if the service runs on multiple instances.
- `ARCHITECTURE.md` must include how the service would be monitored in production.
- `ARCHITECTURE.md` must include what would be improved with more time.
- `README.md` must include a section titled `AI Usage`.
- The `AI Usage` section must answer whether AI tools were used.
- The `AI Usage` section must answer which AI tool was used, if any.
- The `AI Usage` section must answer which parts AI helped with.
- The `AI Usage` section must answer which parts were manually reviewed or modified.
- The `AI Usage` section must answer which part of the code is the most confident area.
- The `AI Usage` section must answer which part of the code is the least confident area.
- AI usage disclosure should be open and honest.

## Submission Requirements
Source: [Submission Requirements](https://github.com/AiVinix/aivinix-interview-assignment#submission-requirements)

- Submit a GitHub repository.
- The submitted repository must contain source code.
- The submitted repository must contain `README.md`.
- The submitted repository must contain `ARCHITECTURE.md`.
- The submitted repository must contain OpenAPI or Swagger documentation.
- The submitted repository must contain automated tests.
- The submitted repository must contain `.env.example`.
- The submitted repository must have a clear commit history.
- The application must be runnable locally.
- Once the project is completed and running locally, send it to `recruit@aivinix.com`.
- The submission email must include your name and contact information.
- The submission email must include your GitHub repository URL.
- The submission email must include any required `.env` values or setup notes needed to run the project locally.

## Follow-up Interview Expectations
Source: [Purpose](https://github.com/AiVinix/aivinix-interview-assignment#purpose), [Follow-up Interview](https://github.com/AiVinix/aivinix-interview-assignment#follow-up-interview)

- You are expected to understand the solution you submit.
- You are expected to be able to explain the decisions you made.
- AI tools are allowed, but you must still be able to explain the submitted solution.
- During the follow-up interview, you may be asked to walk through parts of the code.
- During the follow-up interview, you may be asked to make a small change together.
- The follow-up interview will mainly discuss the submission.
- You may be asked to demonstrate the application.
- You may be asked to explain the architecture.
- You may be asked to explain the caching strategy.
- You may be asked to explain how the code handles external API failure.
- You may be asked to walk through the test cases.
- You may be asked to modify a small part of the code live.
- You may be asked to debug a small issue.
- You may be asked to explain what would be improved for production.
- The assignment explicitly lists these example follow-up changes:
- Add a `limit` query parameter to `GET /items`.
- Add an `X-Cache: HIT` or `X-Cache: MISS` response header.
- Add case-insensitive search.
- Add a `forceRefresh=true` query parameter.
- Improve error handling for an invalid item ID.
