"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.subExpireChatKeyinRedis = void 0;
const message_service_1 = require("../services/message.service");
const redis_service_1 = require("../services/redis.service");
const subExpireChatKeyinRedis = async (key) => {
    try {
        console.log("Key Expired: ", key);
        const mainKey = key.replace("shadow_", "");
        console.log("Main Key: ", mainKey);
        const getMessages = await (0, redis_service_1.getKeyDatafromRedis)(mainKey);
        // console.log("Expired Messages: ", getMessages);
        if (getMessages && getMessages.length > 0) {
            let newMessages = getMessages.filter((m) => "isMessageStored" in m && m.isMessageStored === false);
            // console.log("New Messages: ", newMessages);
            await (0, message_service_1.createMessage)(newMessages);
        }
        await (0, redis_service_1.deleteKeyfromRedis)(mainKey);
    }
    catch (error) {
        await (0, redis_service_1.shadowKeyWithExpireTime)(key, 5);
        console.log("error while subExpireinRedis store message", error);
    }
};
exports.subExpireChatKeyinRedis = subExpireChatKeyinRedis;
//# sourceMappingURL=handleRedisKeyExpire.js.map