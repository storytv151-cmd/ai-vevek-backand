import { updateMemorable } from "../services/memorable.service";
import { setMemoryTimeOnRedis } from "../services/redis.service";
import { redisClientDuplicate } from "./startServer";

export const redisEventHandling = async () => {
  const channel = `main-server-to-memorable-server`;
  await redisClientDuplicate.subscribe(channel, async (data) => {
    console.log("Received data from main server:", data);

    let { userId, expireTime, utcTime } = JSON.parse(data);

    await updateMemorable({
      query: { userId, utcTime },
      update: { expiryTime: expireTime },
    });

    const key = `memory:${userId}:${utcTime}`;
    await setMemoryTimeOnRedis(key, utcTime);
  });
};
