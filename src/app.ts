import express, { NextFunction, Request, Response } from 'express';
import swaggerUi from 'swagger-ui-express';

import { FetchHttpClient, HttpClient } from './clients/http.client.js';
import { createItemsController } from './controllers/items.controller.js';
import { openApiDocument } from './docs/openapi.js';
import { AppConfig, loadConfig } from './lib/config.js';
import { toErrorResponse } from './lib/errors.js';
import { consoleLogger, Logger } from './lib/logger.js';
import { createRateLimitMiddleware } from './lib/rate-limit.js';
import { createItemsRouter } from './routes/items.routes.js';
import {
  createInMemoryItemsCacheStore,
  createItemsCacheService,
  ItemsCacheStore,
} from './services/cache.service.js';
import {
  createInMemoryItemDetailsRepository,
  ItemDetailsRepository,
} from './services/item-details.repository.js';
import { ItemsService } from './services/items.service.js';
import { PokeApiService } from './services/pokeapi.service.js';

export type AppHealthCheck = () => Promise<Record<string, 'up' | 'down'>>;

type CreateAppOptions = {
  config?: AppConfig;
  httpClient?: HttpClient;
  now?: () => number;
  cacheStore?: ItemsCacheStore;
  itemDetailsRepository?: ItemDetailsRepository;
  logger?: Logger;
  healthCheck?: AppHealthCheck;
};

export function createApp(options: CreateAppOptions = {}) {
  const config = options.config ?? loadConfig();
  const httpClient = options.httpClient ?? new FetchHttpClient();
  const logger = options.logger ?? consoleLogger;
  const healthCheck = options.healthCheck ?? (async () => ({}));
  const cacheStore = options.cacheStore ?? createInMemoryItemsCacheStore();
  const itemDetailsRepository =
    options.itemDetailsRepository ?? createInMemoryItemDetailsRepository();
  const pokeApiService = new PokeApiService({
    baseUrl: config.pokeApiBaseUrl,
    httpClient,
    timeoutMs: config.upstreamTimeoutMs,
    retryCount: config.upstreamRetryCount,
  });

  let itemsService: ItemsService;

  const cache = createItemsCacheService({
    refresh: async () => itemsService.refreshItemIds(),
    now: options.now,
    store: cacheStore,
    ttlMs: config.itemsCacheTtlMs,
    staleMs: config.itemsCacheStaleMs,
  });

  itemsService = new ItemsService(pokeApiService, cache, itemDetailsRepository, {
    detailTtlMs: config.itemDetailsTtlMs,
    logger,
    now: options.now,
  });

  const itemsController = createItemsController(itemsService);
  const app = express();

  app.use(express.json());
  app.get('/openapi.json', (_request, response) => {
    response.status(200).json(openApiDocument);
  });
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));
  app.use(
    '/items',
    createRateLimitMiddleware({
      now: options.now,
      windowMs: config.rateLimitWindowMs,
      maxRequests: config.rateLimitMaxRequests,
    }),
    createItemsRouter(itemsController),
  );

  app.get('/health', async (_request, response) => {
    try {
      const checks = await healthCheck();
      const ok = Object.values(checks).every((status) => status === 'up');

      response.status(ok ? 200 : 503).json({
        ok,
        checks,
      });
    } catch (error) {
      logger.error('Health check execution failed.', error);
      response.status(503).json({
        ok: false,
        checks: {},
      });
    }
  });

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    const result = toErrorResponse(error);
    response.status(result.statusCode).json(result.body);
  });

  return app;
}
