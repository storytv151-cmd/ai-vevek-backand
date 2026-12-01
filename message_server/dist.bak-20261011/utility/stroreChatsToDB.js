"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ListenToRedisEvents = void 0;
const handleRedisKeyExpire_1 = require("./handleRedisKeyExpire");
const startServer_1 = require("./startServer");
const ListenToRedisEvents = async () => {
    if (!startServer_1.redisClientDuplicate) {
        console.error("Redis client not initialized or is not connected.");
        return;
    }
    console.log("--Subscribed to Channel--");
    startServer_1.redisClientDuplicate.subscribe("__keyevent@0__:expired", async (key) => {
        if (key.includes("shadow_chat:")) {
            await (0, handleRedisKeyExpire_1.subExpireChatKeyinRedis)(key);
        }
    });
};
exports.ListenToRedisEvents = ListenToRedisEvents;
//# sourceMappingURL=stroreChatsToDB.js.map