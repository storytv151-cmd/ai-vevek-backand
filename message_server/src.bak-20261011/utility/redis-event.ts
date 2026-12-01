import { parseReminder } from "./remider.chat.utility";
import { redisClient, redisClientDuplicate } from "./startServer";

export const subscribeToRedisChannel = async () => {
  await redisClientDuplicate.subscribe(
    "send-message-to-message-server",
    async (data) => {
      console.log("Received data from memorable server:", data);

      let message = await parseReminder({ ...JSON.parse(data) });

      await redisClient.publish(
        "receive-message-from-message-server",
        JSON.stringify(message)
      );
    }
  );
};
