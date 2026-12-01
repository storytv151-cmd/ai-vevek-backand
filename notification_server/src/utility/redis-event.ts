import { sendNotification } from "../helper/notification";
import { redisClientDuplicate } from "./startServer";

export const redisEventHandler = async () => {
  try {
    let event = "notification-sender-server";

    await redisClientDuplicate.subscribe(event, async (payload) => {
      let data = JSON.parse(payload);

      console.log("Received notification data:", data);

      let notificationObj = {
        tokens: Array.isArray(data.fcmToken)
          ? [...data.fcmToken]
          : [data.fcmToken],
        notification: {
          title: data.title,
          body: data.body,
        },
        data: {
          type: data.type,
        },
      };

      await sendNotification(notificationObj);
    });
  } catch (error) {
    console.error("Error subscribing to Redis event:", error);
  }
};
