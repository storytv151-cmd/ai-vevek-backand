import { videoConfig } from "../config";
import { createMockProvider } from "./mock";
import { createReplicateProvider } from "./replicate";
import { VideoProvider } from "./types";

// The provider a generation was created with keeps being used for it (a resumed job must talk to the
// same provider that holds its prediction).
export const getVideoProvider = (name: string): VideoProvider => {
  if (name === "mock") return createMockProvider();
  const { replicateToken } = videoConfig();
  if (!replicateToken) throw new Error("REPLICATE_API_TOKEN is not set");
  return createReplicateProvider(replicateToken);
};
