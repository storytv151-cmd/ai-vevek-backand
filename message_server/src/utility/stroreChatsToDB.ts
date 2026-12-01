import { subExpireChatKeyinRedis } from "./handleRedisKeyExpire";
import { redisClient, redisClientDuplicate } from "./startServer";

export const ListenToRedisEvents = async () => {
  if (!redisClientDuplicate) {
    console.error("Redis client not initialized or is not connected.");
    return;
  }

  // Awaited: if subscribing fails, startup fails instead of running without saves on expiry.
  await redisClientDuplicate.subscribe("__keyevent@0__:expired", async (key) => {
    try {
      if (key.startsWith("shadow_chat:")) {
        await subExpireChatKeyinRedis(key);
      } else if (key.startsWith("shadow_tempchat:")) {
        // Temporary chats are never saved; drop the cached conversation when it expires.
        await redisClient.del(key.replace("shadow_", ""));
      }
    } catch (error) {
      console.log("Error while handling expired key", key, error?.message);
    }
  });
  console.log("--Subscribed to Channel--");
};

// A shadow key without TTL (-1) would never expire: treat it like a missing one.
const shadowAlive = async (mainKey: string) => {
  const ttl = await redisClient.ttl(`shadow_${mainKey}`);
  if (ttl === -1) await redisClient.del(`shadow_${mainKey}`);
  return ttl >= 0;
};

// Safety net for missed expiry events (pub/sub isn't durable: an event published while this server was
// restarting is lost). Every 10 minutes, save chat keys that no longer have a shadow key and drop orphaned
// temp-chat keys. Active chats always have a shadow key, so they are left alone.
export const startChatFlushSweeper = () => {
  let running = false;
  const sweep = async () => {
    if (running || !redisClient) return;
    running = true;
    try {
      for await (const mainKey of redisClient.scanIterator({ MATCH: "chat:*", COUNT: 200 })) {
        if (!(await shadowAlive(mainKey))) {
          await subExpireChatKeyinRedis(`shadow_${mainKey}`);
        }
      }
      for await (const mainKey of redisClient.scanIterator({ MATCH: "tempchat:*", COUNT: 200 })) {
        if (!(await shadowAlive(mainKey))) {
          await redisClient.del(mainKey);
        }
      }
    } catch (error) {
      console.log("Chat flush sweep failed:", error?.message);
    } finally {
      running = false;
    }
  };
  setTimeout(sweep, 60 * 1000);
  setInterval(sweep, 10 * 60 * 1000);
};
