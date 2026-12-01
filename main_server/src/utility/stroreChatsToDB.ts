import { redisClientDuplicate } from "./startServer";

export const ListenToRedisEvents = async () => {
  if (!redisClientDuplicate) {
    console.error("Redis client not initialized or is not connected.");
    return;
  }

  console.log("--Subscribed to Channel--");

  redisClientDuplicate.subscribe(
    "__keyevent@0__:expired",
    async (key: string) => {
      // if (
      //   key.includes("Shadow-Personal_chat-") ||
      //   key.includes("Shadow-Group_chat-")
      // ) {
      // }
    }
  );
};
