import { redisClient, redisClientDuplicate } from "../utility/startServer";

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

  return JSON.parse(chatMessages.messages);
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
    const mainKey = key.replace("shadow_", "");
    const getMessages = await getKeyDatafromRedis(mainKey);
  } catch (error) {
    console.log("error while subExpireinRedis store message", error);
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
