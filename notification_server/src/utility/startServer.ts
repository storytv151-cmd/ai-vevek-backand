import { Application } from "express";
import { createRedisClient } from "./createRedisClient";
import { RedisClientType } from "redis";
import { redisEventHandler } from "./redis-event";

export let redisClient: RedisClientType;
export let redisClientDuplicate: RedisClientType;

export const startServer = async (app: Application, port: number) => {
  try {
    // Create redis client
    const { r, r_d } = await createRedisClient();
    redisClient = r;

    // Duplicate client for pub/sub
    redisClientDuplicate = r_d;

    app.listen(port, () => {
      console.log(
        `server started at port: ${port} with environment set as "${process.env.NODE_ENV}" \n`
      );
    });
    await redisEventHandler();
  } catch (error) {
    console.log(error);
  }
};
