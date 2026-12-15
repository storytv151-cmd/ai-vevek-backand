import { GenerationModel } from "../../models/generation.model";
import { videoConfig } from "./config";
import { creditHooks, getCreditBalance } from "./credits";
import { startVideoWorker } from "./worker";

// Called once the database and Redis are connected.
export const initVideoGeneration = async (redisClient: any, opts: { startWorker: boolean }) => {
  const config = videoConfig();

  // The user service caches the user as JSON under "user:<id>"; keep its videoCredits in step so the
  // profile shows the new balance at once.
  creditHooks.onBalanceChanged = async (userId: string) => {
    const key = `user:${userId}`;
    if ((await redisClient.type(key)) !== "string") return;
    const cached = await redisClient.get(key);
    if (!cached) return;
    let user: any;
    try {
      user = JSON.parse(cached);
    } catch {
      return;
    }
    user.videoCredits = await getCreditBalance(userId);
    await redisClient.set(key, JSON.stringify(user), { KEEPTTL: true });
  };

  await GenerationModel.init().catch((e) => console.error("[video-gen] could not build the generation indexes:", e?.message));

  if (!config.enabled) console.log("[video-gen] VIDEO_GENERATION_ENABLED is off: submits are refused");
  if (config.providerName === "mock") {
    console.warn("[video-gen] GEMINI_VIDEO_API_KEY is not set: the MOCK provider is in use (sample video, no real generation)");
  }

  if (opts.startWorker) return startVideoWorker();
  console.log("[video-gen] worker not started in this process (RUN_WORKER_IN_API=false): run `npm run video-worker`");
  return null;
};
