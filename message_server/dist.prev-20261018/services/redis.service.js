"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getChatMessagesfromRedis = exports.shadowKeyWithExpireTime = exports.redisChatStoreWithShadowKey = exports.deleteKeyfromRedis = exports.deleteChatKeyIfUnchanged = exports.mutateChatMessages = exports.getKeyDatafromRedis = exports.updateUserDetails = void 0;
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
    return chatMessages?.message ? JSON.parse(chatMessages.message) : undefined;
};
exports.getKeyDatafromRedis = getKeyDatafromRedis;
const isWatchError = (error) => error?.name === "WatchError" || /watch/i.test(String(error?.message || ""));
// Read-modify-write of a chat key's message array under WATCH/MULTI (retried on conflict), so two writers
// (two tabs, a like during a send, the expiry flush) can't overwrite each other. `mutate` gets the current
// array (undefined if the key doesn't exist) and returns the new array, or null to leave the key unchanged.
const mutateChatMessages = async (key, mutate) => {
    for (let attempt = 0; attempt < 40; attempt++) {
        try {
            return await startServer_1.redisClient.executeIsolated(async (isolated) => {
                await isolated.watch(key);
                let raw, current, next;
                try {
                    raw = await isolated.hGet(key, "message");
                    current = raw ? JSON.parse(raw) : undefined;
                    next = mutate(Array.isArray(current) ? current : undefined);
                }
                catch (error) {
                    // Don't hand the pooled connection back with a WATCH still armed.
                    await isolated.unwatch().catch(() => undefined);
                    throw error;
                }
                if (next == null) {
                    await isolated.unwatch();
                    return { messages: current, raw: raw ?? null };
                }
                const nextRaw = JSON.stringify(next);
                await isolated.multi().hSet(key, { message: nextRaw }).exec();
                return { messages: next, raw: nextRaw };
            });
        }
        catch (error) {
            if (!isWatchError(error))
                throw error;
            // Someone else wrote the key first: back off a little (randomised) and retry.
            await new Promise((resolve) => setTimeout(resolve, 5 + Math.random() * 10 * Math.min(attempt + 1, 10)));
        }
    }
    throw new Error(`Could not update ${key}: too many concurrent writes`);
};
exports.mutateChatMessages = mutateChatMessages;
// Deletes the chat key only if it still holds exactly `expectedRaw` (nobody appended in between).
const deleteChatKeyIfUnchanged = async (key, expectedRaw) => {
    try {
        return await startServer_1.redisClient.executeIsolated(async (isolated) => {
            await isolated.watch(key);
            const raw = await isolated.hGet(key, "message").catch(async (error) => {
                await isolated.unwatch().catch(() => undefined);
                throw error;
            });
            if (raw !== expectedRaw) {
                await isolated.unwatch();
                return false;
            }
            await isolated.multi().del(key).exec();
            return true;
        });
    }
    catch (error) {
        if (isWatchError(error))
            return false;
        throw error;
    }
};
exports.deleteChatKeyIfUnchanged = deleteChatKeyIfUnchanged;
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
    // SET replaces a key of any type and sets the TTL in the same command.
    await startServer_1.redisClient.set(key, "1", { EX: time });
};
exports.shadowKeyWithExpireTime = shadowKeyWithExpireTime;
const getChatMessagesfromRedis = async (mainKeys) => {
    const chatRoom = await startServer_1.redisClient.exists(mainKeys);
    if (!chatRoom) {
        return undefined;
    }
    const chatMessages = await startServer_1.redisClient.hGetAll(mainKeys);
    // console.log("chatMessagessssssssssss", chatMessages);
    return chatMessages?.message ? JSON.parse(chatMessages.message) : undefined;
};
exports.getChatMessagesfromRedis = getChatMessagesfromRedis;
//# sourceMappingURL=redis.service.js.map