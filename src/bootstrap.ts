import { createPool, Pool } from 'mysql2/promise';
import { createClient } from 'redis';

import { AppHealthCheck, createApp } from './app.js';
import { HttpClient } from './clients/http.client.js';
import { AppConfig, loadConfig } from './lib/config.js';
import { consoleLogger, Logger } from './lib/logger.js';
import {
  initializeItemDetailsSchema,
  MySqlItemDetailsRepository,
} from './services/mysql-item-details.repository.js';
import { RedisItemsCacheStore } from './services/redis-items-cache.store.js';

type BootstrapRedisClient = {
  connect(): Promise<void>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<unknown>;
  ping(): Promise<string>;
  quit(): Promise<void>;
};

type BootstrapMySqlPool = Pick<Pool, 'query' | 'execute' | 'end'>;

type CreateProductionAppOptions = {
  config?: AppConfig;
  httpClient?: HttpClient;
  now?: () => number;
  logger?: Logger;
  createRedisClient?: (config: AppConfig) => BootstrapRedisClient;
  createMySqlPool?: (config: AppConfig) => BootstrapMySqlPool;
  initializeSchema?: (pool: BootstrapMySqlPool) => Promise<void>;
};

export async function createProductionApp(options: CreateProductionAppOptions = {}) {
  const config = options.config ?? loadConfig();
  const logger = options.logger ?? consoleLogger;
  const redisClient =
    options.createRedisClient?.(config) ??
    createClient({
      url: config.redisUrl,
    });

  let mysqlPool: BootstrapMySqlPool | null = null;
  let redisConnected = false;

  try {
    await redisClient.connect();
    redisConnected = true;

    const pool =
      options.createMySqlPool?.(config) ??
      createPool({
        host: config.mysqlHost,
        port: config.mysqlPort,
        user: config.mysqlUser,
        password: config.mysqlPassword,
        database: config.mysqlDatabase,
        waitForConnections: true,
        connectionLimit: 10,
      });
    mysqlPool = pool;

    await (options.initializeSchema ?? initializeItemDetailsSchema)(pool);

    const healthCheck: AppHealthCheck = async () => {
      const [redisStatus, mysqlStatus] = await Promise.all([
        redisClient
          .ping()
          .then(() => 'up' as const)
          .catch(() => 'down' as const),
        pool
          .query('SELECT 1')
          .then(() => 'up' as const)
          .catch(() => 'down' as const),
      ]);

      return {
        redis: redisStatus,
        mysql: mysqlStatus,
      };
    };

    const app = createApp({
      config,
      httpClient: options.httpClient,
      now: options.now,
      logger,
      healthCheck,
      cacheStore: new RedisItemsCacheStore(redisClient, config.redisItemsCacheKey),
      itemDetailsRepository: new MySqlItemDetailsRepository(pool),
    });

    return {
      app,
      async close() {
        await Promise.allSettled([redisClient.quit(), pool.end()]);
      },
    };
  } catch (error) {
    logger.error('Failed to initialize production dependencies.', error);

    const cleanupTasks: Promise<unknown>[] = [];

    if (redisConnected) {
      cleanupTasks.push(redisClient.quit());
    }

    if (mysqlPool !== null) {
      cleanupTasks.push(mysqlPool.end());
    }

    await Promise.allSettled(cleanupTasks);
    throw error;
  }
}
