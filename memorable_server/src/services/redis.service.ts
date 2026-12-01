import axios from "axios";
import { redisClient, redisClientDuplicate } from "../utility/startServer";
import { findMemorable, updateMemorable } from "./memorable.service";

export const updateUserDetails = async (
  userId: string,
  firstName: string,
  lastName: string,
  imageUrl: string
): Promise<boolean> => {
  try {
    await redisClient.hSet(`user:${userId}`, {
      firstName,
      lastName,
      imageUrl,
    });

    return true;
  } catch (error) {
    console.error("Error updating user Details:", error);
    return false;
  }
};

export const getKeyDatafromRedis = async (key: string) => {
  const chatRoom = await redisClient.exists(key);
  if (!chatRoom) {
    return undefined;
  }
  const chatMessages = await redisClient.hGetAll(key);
  // console.log("chatMessagessssssssssss", chatMessages);

  return JSON.parse(chatMessages.message);
};

export const deleteKeyfromRedis = async (key: string) => {
  const chatRoom = await redisClient.exists(key);
  if (!chatRoom) {
    return undefined;
  }
  await redisClient.del(key);

  return { message: "All messages deleted" };
};

export const subExpireChatKeyinRedis = async (key: string) => {
  try {
    console.log("Key Expired: ", key);
    const mainKey = key.replace("memory:", "");
    const userId = mainKey.split(":")[0];
    const utcTime = mainKey.replace(`${userId}:`, "");

    console.log("User ID:", userId);
    console.log("UTC Time:", utcTime);

    let response = await axios.get(
      `http://localhost:5001/user/fcm-token/${userId}`
    );
    console.log("FCM Token:", response.data);

    const fcmToken = response.data;

    const checkMemoryData = await findMemorable({
      query: { userId, utcTime: utcTime },
    });
    console.log("Memory Data:", checkMemoryData);

    if (!checkMemoryData) {
      return false;
    }

    let notificationObj = {
      title: "⏰ Reminder Alert",
      body: `Don't forget: ${checkMemoryData.content}`,
      fcmToken: fcmToken.data == null ? "123" : fcmToken.data.fcmToken,
      type: "reminder-notification",
    };

    let event = "notification-sender-server";
    await redisClient.publish(event, JSON.stringify(notificationObj));

    // await axios.post("http://localhost:5004/notifications/send", {
    //   ...notificationObj,
    //   fcmToken: fcmToken,
    // });

    if (checkMemoryData.type.recurringType === "recurring") {
      const recurringMap: Record<
        string,
        { days: number; expireSeconds: number }
      > = {
        daily: { days: 1, expireSeconds: 60 * 60 * 24 },
        weekly: { days: 7, expireSeconds: 60 * 60 * 24 * 7 },
        monthly: { days: 30, expireSeconds: 60 * 60 * 24 * 30 },
        yearly: { days: 365, expireSeconds: 60 * 60 * 24 * 365 },
      };

      const typeValue = checkMemoryData.type.value;
      const recurringConfig = recurringMap[typeValue];

      if (recurringConfig) {
        await redisClient.hSet(key, {
          expiryTime: checkMemoryData.expiryTime.toString(),
        });

        await redisClient.expire(key, recurringConfig.expireSeconds);

        const newExpiry = new Date(checkMemoryData.expiryTime);
        newExpiry.setDate(newExpiry.getDate() + recurringConfig.days);

        await updateMemorable({
          query: { _id: checkMemoryData._id },
          update: { expiryTime: newExpiry.toString() },
        });
      }
    }

    return true;
  } catch (error) {
    console.log("error while subExpireinRedis store message", error);
    return false;
  }
};

export async function getChatMessages(key) {
  try {
    console.log("Retrieving chat messages.", key);

    let data = await redisClient.hGet(key, "messages");

    return JSON.parse(data);
  } catch (error) {
    console.error("Error retrieving chat messages:", error);
    throw error;
  }
}

export async function updateChatContext(key, messages) {
  try {
    console.log("Updating chat context.");

    await redisClient.hSet(key, {
      messages: JSON.stringify(messages),
    });
  } catch (error) {
    console.error("Error updating chat context:", error);
    throw error;
  }
}

export async function keyExists(key) {
  try {
    return await redisClient.exists(key);
  } catch (error) {
    console.error("Error checking if key exists:", error);
    throw error;
  }
}

export const setMemoryTimeOnRedis = async (key: string, utcTime: string) => {
  try {
    let checkTime = await findMemorable({ query: { utcTime } });
    console.log("Checking memory existence in DB:", checkTime);

    if (!checkTime) {
      return false;
    }

    await redisClient.hSet(key, {
      expiryTime: checkTime.expiryTime,
    });

    const expiryTimeInDateFormate = new Date(checkTime.expiryTime.slice(0, -1));

    await redisClient.expire(
      key,
      Math.floor((expiryTimeInDateFormate.getTime() - Date.now()) / 1000)
    ); // Set expiry time

    // console.log(
    //   "key---------->>",
    //   key,
    //   Math.floor((expiryTimeInDateFormate.getTime() - Date.now()) / 1000)
    // );

    return true;
  } catch (error) {
    console.error("Error setting memory time on Redis:", error);
    return false;
  }
};
