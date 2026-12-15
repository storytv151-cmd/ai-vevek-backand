// Settings of the asynchronous video generation feature. Read on every call, so a changed env var
// (and tests) take effect without re-importing.

export const VIDEO_QUEUE_NAME = "video-generations";

export type VideoTier = {
  model: string;
  resolution: string;
  durationSec: number;
  costPerSecondUsd: number;
  // Inputs the model defines. Sending an input a model does not have risks a rejected request.
  supportsNegativePrompt: boolean;
  supportsSafetyChecker: boolean;
};

// The client never chooses the model: VIDEO_MODEL_TIER does, on the server.
const TIERS: Record<string, VideoTier> = {
  standard: {
    model: "bytedance/seedance-1-lite",
    resolution: "720p",
    durationSec: 5,
    costPerSecondUsd: 0.045, // $0.225 per 5 s clip
    // Checked against the model's published input list (2026-12-14): it has neither input. Content is
    // steered by the safety suffix on every prompt; the provider applies its own moderation.
    supportsNegativePrompt: false,
    supportsSafetyChecker: false,
  },
};

const intEnv = (name: string, fallback: number, min = 0) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= min ? Math.floor(n) : fallback;
};

export const videoConfig = () => {
  const requestedTier = (process.env.VIDEO_MODEL_TIER || "standard").trim().toLowerCase();
  const tierName = TIERS[requestedTier] ? requestedTier : "standard";
  const tier = TIERS[tierName];
  const replicateToken = (process.env.REPLICATE_API_TOKEN || "").trim();
  return {
    // Kill switch: anything but "false"/"0"/"off" leaves the feature on.
    enabled: !/^(false|0|off|no)$/i.test((process.env.VIDEO_GENERATION_ENABLED || "true").trim()),
    tierName,
    tier,
    costUsd: Number((tier.costPerSecondUsd * tier.durationSec).toFixed(4)),
    creditCost: intEnv("CREDITS_PER_VIDEO_GENERATION", 1),
    // Free balance every user gets once, the first time they ask for a video (0 = no free credits).
    starterCredits: intEnv("VIDEO_STARTER_CREDITS", 3),
    // Guest logins can be created without limit, so they get no free credits unless this is turned on.
    starterCreditsForGuests: /^(true|1|on|yes)$/i.test((process.env.VIDEO_STARTER_CREDITS_FOR_GUESTS || "false").trim()),
    // Accounts (login emails, comma separated) that make videos without credits and without the daily
    // limit, e.g. the store review account. Every video they make is still paid for at the provider.
    unlimitedEmails: (process.env.VIDEO_UNLIMITED_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
    runWorkerInApi: !/^(false|0|off|no)$/i.test((process.env.RUN_WORKER_IN_API || "true").trim()),
    replicateToken,
    providerName: replicateToken ? ("replicate" as const) : ("mock" as const),
    submitsPerMinute: 5,
    videosPerDay: 20,
    timeoutMs: intEnv("VIDEO_TIMEOUT_MS", 8 * 60 * 1000, 1),
    pollIntervalMs: intEnv("VIDEO_POLL_INTERVAL_MS", 5000, 1),
    maxAttempts: intEnv("VIDEO_JOB_MAX_ATTEMPTS", 5, 1),
    workerConcurrency: intEnv("VIDEO_WORKER_CONCURRENCY", 2, 1),
    pollAfterMs: 4000,
    estimatedSeconds: 120,
  };
};

export const DEFAULT_MOTION_PROMPT =
  "Bring this photo to life with natural, subtle motion and a gentle camera move";
export const PROMPT_SAFETY_SUFFIX = ", family friendly, fully clothed, non-explicit";
export const NEGATIVE_PROMPT =
  "nudity, nude, naked, nsfw, sexual content, explicit, pornographic, lingerie, gore, blood, graphic injury, violence, weapons, self-harm";

export const ASPECT_RATIOS = ["16:9", "9:16", "1:1"] as const;
export const FINAL_STATUSES = ["succeeded", "failed", "canceled"] as const;
export const OPEN_STATUSES = ["queued", "processing"] as const;
