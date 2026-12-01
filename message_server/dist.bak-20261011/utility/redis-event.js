"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.subscribeToRedisChannel = void 0;
const remider_chat_utility_1 = require("./remider.chat.utility");
const startServer_1 = require("./startServer");
const subscribeToRedisChannel = async () => {
    await startServer_1.redisClientDuplicate.subscribe("send-message-to-message-server", async (data) => {
        console.log("Received data from memorable server:", data);
        let message = await (0, remider_chat_utility_1.parseReminder)({ ...JSON.parse(data) });
        await startServer_1.redisClient.publish("receive-message-from-message-server", JSON.stringify(message));
    });
};
exports.subscribeToRedisChannel = subscribeToRedisChannel;
//# sourceMappingURL=redis-event.js.map