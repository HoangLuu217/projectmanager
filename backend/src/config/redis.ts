import { createClient, type RedisClientType } from 'redis';

let client: RedisClientType | null = null;
let connecting: Promise<RedisClientType | null> | null = null;
let lastConnectionErrorAt = 0;
let consecutiveResetErrors = 0;
let redisDisabledUntil = 0;
let cooldownWarnedUntil = 0;

const CONNECTION_ERROR_LOG_WINDOW_MS = 30000;
const RESET_ERROR_THRESHOLD = 5;
const REDIS_COOLDOWN_MS = 120000;
const CONNECT_TIMEOUT_FALLBACK_MS = 1200;

const shouldUseTls = (redisUrl: string): boolean => redisUrl.startsWith('rediss://');

const enterCooldown = (reason: string): void => {
  redisDisabledUntil = Date.now() + REDIS_COOLDOWN_MS;
  connecting = null;

  if (client) {
    try {
      client.disconnect();
    } catch {
      // no-op
    }
  }

  client = null;
  consecutiveResetErrors = 0;

  if (cooldownWarnedUntil < redisDisabledUntil) {
    cooldownWarnedUntil = redisDisabledUntil;
    console.warn(`[redis] temporarily disabled for 120s (${reason})`);
  }
};

const shouldThrottleErrorLog = (error: unknown): boolean => {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code)
    : '';

  if (code !== 'ECONNRESET') {
    return false;
  }

  const now = Date.now();
  if (now - lastConnectionErrorAt < CONNECTION_ERROR_LOG_WINDOW_MS) {
    return true;
  }

  lastConnectionErrorAt = now;
  return false;
};

const connectClient = async (): Promise<RedisClientType | null> => {
  if (Date.now() < redisDisabledUntil) {
    cooldownWarnedUntil = redisDisabledUntil;
    return null;
  }

  if (!client) {
    return null;
  }

  if (client.isReady) {
    return client;
  }

  connecting ??= Promise.race<RedisClientType | null>([
    client.connect()
      .then(() => {
        connecting = null;
        return client;
      })
      .catch((error) => {
        console.error('[redis] connection failed:', error);
        connecting = null;
        client = null;
        return null;
      }),
    new Promise<RedisClientType | null>((resolve) => {
      setTimeout(() => {
        enterCooldown('connect timeout');
        resolve(null);
      }, CONNECT_TIMEOUT_FALLBACK_MS);
    }),
  ]);

  return connecting;
};

export const getRedisClient = async (): Promise<RedisClientType | null> => {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return null;
  }

  if (Date.now() < redisDisabledUntil) {
    cooldownWarnedUntil = redisDisabledUntil;
    return null;
  }

  if (client) {
    return connectClient();
  }

  client = createClient({
    url: redisUrl,
    socket: {
      tls: shouldUseTls(redisUrl),
      keepAlive: 5000,
      connectTimeout: 10000,
      reconnectStrategy: (retries) => Math.min(retries * 100, 2000),
    },
  });

  client.on('error', (error) => {
    const code = typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

    if (code === 'ECONNRESET') {
      consecutiveResetErrors += 1;
      if (consecutiveResetErrors >= RESET_ERROR_THRESHOLD) {
        enterCooldown('repeated ECONNRESET errors');
      }
    } else {
      consecutiveResetErrors = 0;
    }

    if (shouldThrottleErrorLog(error)) {
      return;
    }

    console.error('[redis] client error:', error);
  });

  return connectClient();
};
