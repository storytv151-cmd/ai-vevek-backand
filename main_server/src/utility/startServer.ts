import { Application } from "express";
import { createRedisClient } from "./createRedisClient";
import { RedisClientType } from "redis";
import { redisEventHandling } from "./redis-event";
import { socketConnection } from "./socket";

export let redisClient: RedisClientType;
export let redisClientDuplicate: RedisClientType;
export let io = require("socket.io")(); // Declare io here to make it accessible in other files
export const startServer = async (app: Application, port: number) => {
  try {
    // Create redis client
    const { r, r_d } = await createRedisClient();
    redisClient = r;

    // Duplicate client for pub/sub
    redisClientDuplicate = r_d;

    const http = require("http").createServer(app);

    io.attach(http, {
      cors: {
        origin: "*",
        methods: ["GET", "POST"],
        allowedHeaders: ["x-auth-token"],
        credentials: true,
      },
      // transports: ["websocket", "polling"], // allow upgrade
    });

    http.listen(port, () => {
      console.log(
        `server started at port: ${port} with environment set as "${process.env.NODE_ENV}" \n`
      );
    });

    await redisEventHandling();
    await socketConnection();
  } catch (error) {
    console.log(error);
  }
};
