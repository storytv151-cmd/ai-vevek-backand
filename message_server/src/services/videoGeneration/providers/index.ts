import { videoConfig } from "../config";
import { createGeminiVideoProvider } from "./gemini";
import { createMockProvider } from "./mock";
import { VideoProvider } from "./types";

// The provider a generation was created with keeps being used for it (a resumed job must talk to the
// same provider that holds its prediction).
export const getVideoProvider = (name: string): VideoProvider => {
  if (name === "mock") return createMockProvider();
  if (name === "gemini") {
    const { geminiVideoKey } = videoConfig();
    if (!geminiVideoKey) throw new Error("GEMINI_VIDEO_API_KEY is not set");
    return createGeminiVideoProvider(geminiVideoKey);
  }
  // e.g. "replicate": no longer available. Its open generations fail and are refunded.
  throw new Error(`Video provider "${name}" is no longer available`);
};
