// Standalone video generation worker: `npm run video-worker`.
// Only needed when the API runs with RUN_WORKER_IN_API=false; by default the API process runs the worker.
import "dotenv/config";
import mongoose from "mongoose";
import { createRedisClient } from "./utility/createRedisClient";
import { initVideoGeneration } from "./services/videoGeneration/bootstrap";
import { videoDeps } from "./services/videoGeneration/deps";

(async () => {
  await mongoose.connect(process.env.DB_URL);
  const { r, r_d } = await createRedisClient();
  await r_d.disconnect().catch(() => undefined); // no subscriptions here
  videoDeps.publish = async (channel, payload) => {
    await r.publish(channel, payload);
  };
  const worker = await initVideoGeneration(r, { startWorker: true });

  const shutdown = async (signal: string) => {
    console.log(`${signal}: stopping the video worker`);
    await Promise.race([worker?.stop(), new Promise((resolve) => setTimeout(resolve, 10000))]);
    process.exit(0);
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
})().catch((error) => {
  console.error("Video worker failed to start:", error?.message);
  process.exit(1);
});
