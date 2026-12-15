import { VideoPollResult, VideoPrediction, VideoProvider } from "./types";

// MOCK PROVIDER: used only when GEMINI_VIDEO_API_KEY is not set. It makes no video: about 8 seconds after
// "submit" it reports success with a fixed sample mp4, so the whole pipeline can run locally.
// Generations made with it are recorded with provider "mock".

export const MOCK_DELAY_MS = 8000;
const sampleUrl = () =>
  process.env.MOCK_VIDEO_URL || "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";

export const createMockProvider = (delayMs = MOCK_DELAY_MS): VideoProvider => ({
  name: "mock",

  // The start time is part of the id, so a restarted worker can resume the "prediction".
  async submit() {
    const id = `mock_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    console.warn(`[video-gen] MOCK PROVIDER in use (no GEMINI_VIDEO_API_KEY): prediction ${id} returns a sample video`);
    return { id };
  },

  async poll(prediction: VideoPrediction): Promise<VideoPollResult> {
    const startedAt = Number(prediction.id.split("_")[1]) || 0;
    const elapsed = Date.now() - startedAt;
    if (elapsed < delayMs / 4) return { status: "starting" };
    if (elapsed < delayMs) return { status: "processing" };
    return { status: "succeeded", outputUrl: sampleUrl() };
  },

  async cancel() {},
});
