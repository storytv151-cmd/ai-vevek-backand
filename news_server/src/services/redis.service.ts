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

export async function getChatMessages(key) {
  try {
    console.log("Retrieving chat messages.", key);

    let data = await redisClient.hGet(key, "message");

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
      message: JSON.stringify(messages),
    });
    return true;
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

export const redisChatStoreWithShadowKey = async (
  shadowKeys: string,
  chatLoadvalue: string
) => {
  const chatRoom = await redisClient.exists(shadowKeys);

  if (!chatRoom) {
    await redisClient.hSet(shadowKeys, {
      message: JSON.stringify([chatLoadvalue]),
    });

    // await redisClient.expire(shadowKeys, 1800); // 30 minutes
  } else {
    const chatMessages = await redisClient.hGetAll(shadowKeys);
    const chatMessagesArray = JSON.parse(chatMessages.message);
    chatMessagesArray.push(chatLoadvalue);
    await redisClient.hSet(shadowKeys, {
      message: JSON.stringify(chatMessagesArray),
    });
  }
};

export const shadowKeyWithExpireTime = async (key: string, time: number) => {
  await redisClient.hSet(key, {
    message: JSON.stringify("hii"),
  });

  await redisClient.expire(key, time); // 1 hour

  console.log(`Shadow key ${key} set with expiration time of ${time} seconds`);
};

export const getChatMessagesfromRedis = async (mainKeys: string) => {
  const chatRoom = await redisClient.exists(mainKeys);
  if (!chatRoom) {
    return undefined;
  }
  const chatMessages = await redisClient.hGetAll(mainKeys);
  // console.log("chatMessagessssssssssss", chatMessages);

  return JSON.parse(chatMessages.message);
};
