import axios from "axios";
import { getVideoProvider } from "./providers";
import { VideoProvider } from "./providers/types";
import { enqueueVideoJob } from "./queue";
import { GenerationStorage, getGenerationStorage } from "./storage";

// Everything the feature reaches outside MongoDB, in one replaceable place (tests swap these).

const redis = () => {
  const { redisClient } = require("../../utility/startServer");
  if (!redisClient) throw new Error("Redis is not connected");
  return redisClient;
};

const MAX_VIDEO_BYTES = 200 * 1024 * 1024;

export const videoDeps: {
  getProvider: (name: string) => VideoProvider;
  getStorage: () => GenerationStorage;
  enqueue: (generationId: any) => Promise<void>;
  // Counts this submit in the user's current minute; returns the count and the seconds left in the window.
  countSubmit: (userId: string) => Promise<{ count: number; resetInSec: number }>;
  publish: (channel: string, payload: string) => Promise<void>;
  download: (url: string) => Promise<Buffer>;
  sleep: (ms: number) => Promise<void>;
} = {
  getProvider: getVideoProvider,
  getStorage: getGenerationStorage,
  enqueue: enqueueVideoJob,

  async countSubmit(userId) {
    const key = `ratelimit:video-submit:${userId}`;
    const count = await redis().incr(key);
    let ttl = await redis().ttl(key);
    if (count === 1 || ttl < 0) {
      await redis().expire(key, 60);
      ttl = 60;
    }
    return { count, resetInSec: ttl };
  },

  async publish(channel, payload) {
    await redis().publish(channel, payload);
  },

  async download(url) {
    const res = await axios.get(url, {
      responseType: "arraybuffer",
      timeout: 120000,
      maxContentLength: MAX_VIDEO_BYTES,
      maxBodyLength: MAX_VIDEO_BYTES,
    });
    const buffer = Buffer.from(res.data);
    if (buffer.length === 0) throw new Error("The provider returned an empty video file");
    return buffer;
  },

  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};
