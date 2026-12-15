import { Redis } from 'ioredis';

import { buildApp } from './app';
import { memoryCache, redisCache } from './cache';
import { loadConfig } from './config';

const config = loadConfig(process.env);

const cache = config.redisUrl
  ? redisCache(
      // Fail fast when Redis is down: the request goes to CoinGecko instead of waiting.
      new Redis(config.redisUrl, { maxRetriesPerRequest: 1, enableOfflineQueue: false }).on(
        'error',
        (error: Error) => console.warn('Redis:', error.message),
      ),
      (error) => console.warn('Redis:', error instanceof Error ? error.message : error),
    )
  : memoryCache();

const app = buildApp(config, { logger: true, cache });

app.startAlerts();

app.listen({ port: config.port, host: '0.0.0.0' }).catch((error: unknown) => {
  app.log.error(error);
  process.exit(1);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void app.close());
}
