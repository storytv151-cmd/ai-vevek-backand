"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getChatMessagesfromRedis = exports.shadowKeyWithExpireTime = exports.redisChatStoreWithShadowKey = exports.deleteKeyfromRedis = exports.getKeyDatafromRedis = exports.updateUserDetails = void 0;
exports.getChatMessages = getChatMessages;
exports.updateChatContext = updateChatContext;
exports.keyExists = keyExists;
const startServer_1 = require("../utility/startServer");
const updateUserDetails = async (userId, firstName, lastName, imageUrl) => {
    try {
        await startServer_1.redisClient.hSet(`user:${userId}`, {
            firstName,
            lastName,
            imageUrl,
        });
        return true;
    }
    catch (error) {
        console.error("Error updating user Details:", error);
        return false;
    }
};
exports.updateUserDetails = updateUserDetails;
const getKeyDatafromRedis = async (key) => {
    const chatRoom = await startServer_1.redisClient.exists(key);
    if (!chatRoom) {
        return undefined;
    }
    const chatMessages = await startServer_1.redisClient.hGetAll(key);
    // console.log("chatMessagessssssssssss", chatMessages);
    return JSON.parse(chatMessages.message);
};
exports.getKeyDatafromRedis = getKeyDatafromRedis;
const deleteKeyfromRedis = async (key) => {
    const chatRoom = await startServer_1.redisClient.exists(key);
    if (!chatRoom) {
        return undefined;
    }
    await startServer_1.redisClient.del(key);
    return { message: "All messages deleted" };
};
exports.deleteKeyfromRedis = deleteKeyfromRedis;
async function getChatMessages(key) {
    try {
        console.log("Retrieving chat messages.", key);
        let data = await startServer_1.redisClient.hGet(key, "message");
        return JSON.parse(data);
    }
    catch (error) {
        console.error("Error retrieving chat messages:", error);
        throw error;
    }
}
async function updateChatContext(key, messages) {
    try {
        console.log("Updating chat context.");
        await startServer_1.redisClient.hSet(key, {
            message: JSON.stringify(messages),
        });
        return true;
    }
    catch (error) {
        console.error("Error updating chat context:", error);
        throw error;
    }
}
async function keyExists(key) {
    try {
        return await startServer_1.redisClient.exists(key);
    }
    catch (error) {
        console.error("Error checking if key exists:", error);
        throw error;
    }
}
const redisChatStoreWithShadowKey = async (shadowKeys, chatLoadvalue) => {
    const chatRoom = await startServer_1.redisClient.exists(shadowKeys);
    if (!chatRoom) {
        await startServer_1.redisClient.hSet(shadowKeys, {
            message: JSON.stringify([chatLoadvalue]),
        });
        // await redisClient.expire(shadowKeys, 1800); // 30 minutes
    }
    else {
        const chatMessages = await startServer_1.redisClient.hGetAll(shadowKeys);
        const chatMessagesArray = JSON.parse(chatMessages.message);
        chatMessagesArray.push(chatLoadvalue);
        await startServer_1.redisClient.hSet(shadowKeys, {
            message: JSON.stringify(chatMessagesArray),
        });
    }
};
exports.redisChatStoreWithShadowKey = redisChatStoreWithShadowKey;
const shadowKeyWithExpireTime = async (key, time) => {
    await startServer_1.redisClient.hSet(key, {
        message: JSON.stringify("hii"),
    });
    await startServer_1.redisClient.expire(key, time); // 1 hour
    console.log(`Shadow key ${key} set with expiration time of ${time} seconds`);
};
exports.shadowKeyWithExpireTime = shadowKeyWithExpireTime;
const getChatMessagesfromRedis = async (mainKeys) => {
    const chatRoom = await startServer_1.redisClient.exists(mainKeys);
    if (!chatRoom) {
        return undefined;
    }
    const chatMessages = await startServer_1.redisClient.hGetAll(mainKeys);
    // console.log("chatMessagessssssssssss", chatMessages);
    return JSON.parse(chatMessages.message);
};
exports.getChatMessagesfromRedis = getChatMessagesfromRedis;
//# sourceMappingURL=redis.service.js.map