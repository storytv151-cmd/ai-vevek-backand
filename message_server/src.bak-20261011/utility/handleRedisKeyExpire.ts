import { createMessage } from "../services/message.service";
import {
  deleteKeyfromRedis,
  getKeyDatafromRedis,
  shadowKeyWithExpireTime,
} from "../services/redis.service";

export const subExpireChatKeyinRedis = async (key: string) => {
  try {
    console.log("Key Expired: ", key);
    const mainKey = key.replace("shadow_", "");
    console.log("Main Key: ", mainKey);

    const getMessages = await getKeyDatafromRedis(mainKey);
    // console.log("Expired Messages: ", getMessages);

    if (getMessages && getMessages.length > 0) {
      let newMessages = getMessages.filter(
        (m) => "isMessageStored" in m && m.isMessageStored === false
      );

      // console.log("New Messages: ", newMessages);

      await createMessage(newMessages);
    }

    await deleteKeyfromRedis(mainKey);
  } catch (error) {
    await shadowKeyWithExpireTime(key, 5);
    console.log("error while subExpireinRedis store message", error);
  }
};
