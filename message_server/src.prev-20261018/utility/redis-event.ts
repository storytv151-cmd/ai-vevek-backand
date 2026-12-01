import { parseReminder } from "./remider.chat.utility";
import { redisClient, redisClientDuplicate } from "./startServer";

export const subscribeToRedisChannel = async () => {
  await redisClientDuplicate.subscribe(
    "send-message-to-message-server",
    async (data) => {
      // Errors here must not escape the subscriber callback (an unhandled rejection), and the
      // memorable server should always get an answer.
      let request: any = {};
      let message: any;
      try {
        request = JSON.parse(data);
        message = await parseReminder({ ...request });
      } catch (error) {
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
        await redisClient.publish(
          "receive-message-from-message-server",
          JSON.stringify(message)
        );
      } catch (error) {
        console.log("Could not publish reminder reply:", error?.message);
      }
    }
  );
};
