import { createClient, type RedisClientType } from 'redis';

let client: RedisClientType | null = null;
let connecting: Promise<RedisClientType | null> | null = null;

export const getRedisClient = async (): Promise<RedisClientType | null> => {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return null;
  }

  if (client) {
    return client;
  }

  if (!connecting) {
    client = createClient({ url: redisUrl });
    client.on('error', (error) => {
      console.error('[redis] client error:', error);
    });

    connecting = client.connect()
      .then(() => client)
      .catch((error) => {
        console.error('[redis] connection failed:', error);
        client = null;
        return null;
      });
  }

  return connecting;
};
