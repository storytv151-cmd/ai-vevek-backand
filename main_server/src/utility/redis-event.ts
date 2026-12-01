import { io, redisClientDuplicate } from "./startServer";

export const redisEventHandling = async () => {
  try {
    const channel = `memorable-to-main-server`;

    await redisClientDuplicate.subscribe(channel, async (data) => {
      try {
        const { userId, utcTime } = JSON.parse(data);

        io.to(userId.toString()).emit("sent-UTC-time", {
          userId,
          utcTime,
        });
      } catch (err) {
        console.error("❌ Error handling memorable-to-main-server data:", err);
      }
    });

    const messageServer = `message-to-main-server`;

    await redisClientDuplicate.subscribe(messageServer, async (data) => {
      try {
        const messageServerData = JSON.parse(data);
        const { socketType } = messageServerData;

        if (socketType === "update-session") {
          delete messageServerData.socketType;
          console.log("🟢 update-session:", messageServerData);

          io.to(messageServerData.userId.toString()).emit("update-session", [
            { ...messageServerData },
          ]);
        } 
        else if (socketType === "create-session") {
          console.log("🟢 create-session:", messageServerData);

          delete messageServerData.socketType;
          io.to(messageServerData.userId.toString()).emit("create-session", [
            { ...messageServerData },
          ]);
        } 
        else {
          console.warn("⚠️ Unknown socketType:", socketType);
        }
      } catch (err) {
        console.error("❌ Error handling message-to-main-server data:", err);
      }
    });

    console.log("✅ Redis event handling initialized successfully.");
  } catch (err) {
    console.error("❌ Failed to initialize redisEventHandling:", err);
  }
};

