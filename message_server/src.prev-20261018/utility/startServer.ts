import { Application } from "express";
import { connectToDB } from "./connectToDB";
import { createRedisClient } from "./createRedisClient";
import { RedisClientType } from "redis";
import { subscribeToRedisChannel } from "./redis-event";

export let redisClient: RedisClientType;
export let redisClientDuplicate: RedisClientType;

export let io = require("socket.io")(); // Declare io here to make it accessible in other files
export let httpServer: any; // the API listener (closed on shutdown)
export const startServer = async (app: Application, port: number) => {
  try {
    // Connect to the database
    await connectToDB();

    // Create redis client
    const { r, r_d } = await createRedisClient();
    redisClient = r;

    // Duplicate client for pub/sub
    redisClientDuplicate = r_d;

    const http = require("http").createServer(app);

    httpServer = app.listen(port, () => {
      console.log(
        `server started at port: ${port} with environment set as "${process.env.NODE_ENV}" \n`
      );
    });

    io.attach(http, {
      cors: {
        origin: "*",
        methods: ["GET", "POST"],
        allowedHeaders: ["x-auth-token"],
        credentials: true,
      },
    });

    await subscribeToRedisChannel();
  } catch (error) {
    console.log("Server failed to start:", error);
    process.exit(1);
  }
};
