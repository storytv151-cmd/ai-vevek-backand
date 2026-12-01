"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.startChatFlushSweeper = exports.ListenToRedisEvents = void 0;
const handleRedisKeyExpire_1 = require("./handleRedisKeyExpire");
const startServer_1 = require("./startServer");
const ListenToRedisEvents = async () => {
    if (!startServer_1.redisClientDuplicate) {
        console.error("Redis client not initialized or is not connected.");
        return;
    }
    // Awaited: if subscribing fails, startup fails instead of running without saves on expiry.
    await startServer_1.redisClientDuplicate.subscribe("__keyevent@0__:expired", async (key) => {
        try {
            if (key.startsWith("shadow_chat:")) {
                await (0, handleRedisKeyExpire_1.subExpireChatKeyinRedis)(key);
            }
            else if (key.startsWith("shadow_tempchat:")) {
                // Temporary chats are never saved; drop the cached conversation when it expires.
                await startServer_1.redisClient.del(key.replace("shadow_", ""));
            }
        }
        catch (error) {
            console.log("Error while handling expired key", key, error?.message);
        }
    });
    console.log("--Subscribed to Channel--");
};
exports.ListenToRedisEvents = ListenToRedisEvents;
// A shadow key without TTL (-1) would never expire: treat it like a missing one.
const shadowAlive = async (mainKey) => {
    const ttl = await startServer_1.redisClient.ttl(`shadow_${mainKey}`);
    if (ttl === -1)
        await startServer_1.redisClient.del(`shadow_${mainKey}`);
    return ttl >= 0;
};
// Safety net for missed expiry events (pub/sub isn't durable: an event published while this server was
// restarting is lost). Every 10 minutes, save chat keys that no longer have a shadow key and drop orphaned
// temp-chat keys. Active chats always have a shadow key, so they are left alone.
const startChatFlushSweeper = () => {
    let running = false;
    const sweep = async () => {
        if (running || !startServer_1.redisClient)
            return;
        running = true;
        try {
            for await (const mainKey of startServer_1.redisClient.scanIterator({ MATCH: "chat:*", COUNT: 200 })) {
                if (!(await shadowAlive(mainKey))) {
                    await (0, handleRedisKeyExpire_1.subExpireChatKeyinRedis)(`shadow_${mainKey}`);
                }
            }
            for await (const mainKey of startServer_1.redisClient.scanIterator({ MATCH: "tempchat:*", COUNT: 200 })) {
                if (!(await shadowAlive(mainKey))) {
                    await startServer_1.redisClient.del(mainKey);
                }
            }
        }
        catch (error) {
            console.log("Chat flush sweep failed:", error?.message);
        }
        finally {
            running = false;
        }
    };
    setTimeout(sweep, 60 * 1000);
    setInterval(sweep, 10 * 60 * 1000);
};
exports.startChatFlushSweeper = startChatFlushSweeper;
//# sourceMappingURL=stroreChatsToDB.js.map