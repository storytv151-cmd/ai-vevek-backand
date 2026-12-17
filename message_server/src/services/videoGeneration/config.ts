// Settings of the asynchronous video generation feature. Read on every call, so a changed env var
// (and tests) take effect without re-importing.

export const VIDEO_QUEUE_NAME = "video-generations";

export type VideoTier = {
  model: string;
  resolution: string;
  durationSec: number;
  costPerSecondUsd: number;
};

// The client never chooses the model: VIDEO_MODEL_TIER does, on the server.
const TIERS: Record<string, VideoTier> = {
  standard: {
    // Gemini API (Interactions API). It has no negative-prompt input; content is steered by the safety
    // suffix on every prompt, and Google applies its own filters.
    model: "gemini-omni-1.2-flash",
    resolution: "720p",
    durationSec: 5,
    costPerSecondUsd: 0.07, // about $0.35 per 5 s clip at 720p (Google's published estimate, Dec 2026)
  },
};

// Google Play review account: unlimited videos (no credits, no daily limit) so reviewers can test the feature.
const BUILT_IN_UNLIMITED_EMAILS = ["aivana.review@gmail.com"];

const intEnv =(name: string, fallback: number, min = 0) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n >= min ? Math.floor(n) : fallback;
};

export const videoConfig = () => {
  const requestedTier = (process.env.VIDEO_MODEL_TIER || "standard").trim().toLowerCase();
  const tierName = TIERS[requestedTier] ? requestedTier : "standard";
  const tier = TIERS[tierName];
  // Its own key, so video can use a different Google project than chat (GEMINI_API_KEY).
  const geminiVideoKey = (process.env.GEMINI_VIDEO_API_KEY || "").trim();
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
    // BUILT_IN_UNLIMITED_EMAILS always count, so the review account works even where the env var is unset.
    unlimitedEmails: Array.from(
      new Set([
        ...BUILT_IN_UNLIMITED_EMAILS,
        ...(process.env.VIDEO_UNLIMITED_EMAILS || "")
          .split(",")
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean),
      ])
    ),
    runWorkerInApi: !/^(false|0|off|no)$/i.test((process.env.RUN_WORKER_IN_API || "true").trim()),
    geminiVideoKey,
    providerName: geminiVideoKey ? ("gemini" as const) : ("mock" as const),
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

// The model makes only these two.
export const ASPECT_RATIOS = ["16:9", "9:16"] as const;
export const FINAL_STATUSES = ["succeeded", "failed", "canceled"] as const;
export const OPEN_STATUSES = ["queued", "processing"] as const;
