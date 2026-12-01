import { findImage, saveMediaInDB } from "../services/image.service";
import { getChatMessages, keyExists } from "../services/redis.service";
import { updateUser } from "../services/user.service";
import { redisClient, redisClientDuplicate } from "./startServer";

export const subscribeToRedisChannel = async () => {
  await redisClientDuplicate.subscribe("media-upload-publish", async (data) => {
    console.log("Received data from memorable server:", data);

    // let checkData = await findImage({ query: { _id: JSON.parse(data)._id } });

    // if (checkData) {
    //   return;
    // }
    // await redisClientDuplicate.unsubscribe("media-upload");
    let media = await saveMediaInDB({ ...JSON.parse(data) });

    // await redisClient.publish("media-upload-subscribed", JSON.stringify(media));
    return true;
  });

  await redisClientDuplicate.subscribe(
    "message-limit-increese",
    async (data) => {
      console.log("Received data from message-limit-increese:", data);

      let userData = JSON.parse(data);

      let u = await updateUser({
        query: { _id: userData.userId },
        update: { $inc: { messageLimit: 1 } },
      });

      let key = `user:${userData.userId}`;
      if (await keyExists(key)) {
        await redisClient.del(key);
        // let data = await redisClient.get(key);
        // let userRedisData = JSON.parse(data);

        // userRedisData.messageLimit = userRedisData.messageLimit + 1;
        await redisClient.set(key, JSON.stringify(u));
      }

      return true;
    }
  );

  await redisClientDuplicate.subscribe("image-limit-increese", async (data) => {
    console.log("Received data from image-limit-increese:", data);

    let userData = JSON.parse(data);

    let u = await updateUser({
      query: { _id: userData.userId },
      update: { $inc: { imageLimit: 1 } },
    });

    let key = `user:${userData.userId}`;
    if (await keyExists(key)) {
      await redisClient.del(key);
      // let data = await redisClient.get(key);
      // let userRedisData = JSON.parse(data);

      // userRedisData.messageLimit = userRedisData.messageLimit + 1;
      await redisClient.set(key, JSON.stringify(u));
    }

    return true;
  });

  await redisClientDuplicate.subscribe(
    "memorable-limit-increese",
    async (data) => {
      console.log("Received data from memorable-limit-increese:", data);

      let userData = JSON.parse(data);

      let u = await updateUser({
        query: { _id: userData.userId },
        update: { $inc: { memorableLimit: 1 } },
      });

      let key = `user:${userData.userId}`;
      if (await keyExists(key)) {
        await redisClient.del(key);
        // let data = await redisClient.get(key);
        // let userRedisData = JSON.parse(data);

        // userRedisData.messageLimit = userRedisData.messageLimit + 1;
        await redisClient.set(key, JSON.stringify(u));
      }

      return true;
    }
  );
};
