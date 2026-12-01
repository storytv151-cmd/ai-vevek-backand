import { io, redisClient } from "./startServer";

export const socketConnection = async () => {
  io.on("connection", async (socket: any) => {
    console.log("Main server: New client connected");

    socket.on("setup", (details) => {
      console.log("------socket setup details------", details);

      socket.join(details.userId);
    });

    socket.on(
      "receive-memorable-time",
      async ({ userId, expireTime, utcTime }) => {
        console.log("Main server got local time:", {
          userId,
          expireTime,
          utcTime,
        });

        const channel = `main-server-to-memorable-server`;

        await redisClient.publish(
          channel,
          JSON.stringify({
            userId,
            expireTime,
            utcTime,
          })
        );
      }
    );

    socket.on("disconnect", () => {
      console.log("Main server: Client disconnected");
    });
  });
};
