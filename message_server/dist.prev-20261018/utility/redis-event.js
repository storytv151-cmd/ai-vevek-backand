"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.subscribeToRedisChannel = void 0;
const remider_chat_utility_1 = require("./remider.chat.utility");
const startServer_1 = require("./startServer");
const subscribeToRedisChannel = async () => {
    await startServer_1.redisClientDuplicate.subscribe("send-message-to-message-server", async (data) => {
        // Errors here must not escape the subscriber callback (an unhandled rejection), and the
        // memorable server should always get an answer.
        let request = {};
        let message;
        try {
            request = JSON.parse(data);
            message = await (0, remider_chat_utility_1.parseReminder)({ ...request });
        }
        catch (error) {
            console.log("Reminder request failed:", error?.message);
            message = {
                isSchedule: false,
                task: null,
                datetime: null,
                message: "Sorry, I couldn't process that right now. Please try again.",
                content: request?.message ?? "",
                isJustResponse: true,
                scheduleType: null,
                title: null,
                description: [],
            };
        }
        try {
            await startServer_1.redisClient.publish("receive-message-from-message-server", JSON.stringify(message));
        }
        catch (error) {
            console.log("Could not publish reminder reply:", error?.message);
        }
    });
};
exports.subscribeToRedisChannel = subscribeToRedisChannel;
//# sourceMappingURL=redis-event.js.map