import crypto from "crypto";
import mongoose, { Types } from "mongoose";
import { GenerationModel } from "../../models/generation.model";
import { FINAL_STATUSES, NEGATIVE_PROMPT, OPEN_STATUSES, videoConfig } from "./config";
import { videoDeps } from "./deps";
import { FinalJobError } from "./errors";
import { markGenerationFailed } from "./generation.service";
import { ProviderError } from "./providers/types";
import {
  claimVideoJob,
  completeVideoJob,
  enqueueVideoJob,
  ensureQueueIndexes,
  JOB_LOCK_MS,
  renewVideoJobLock,
  retryVideoJobLater,
  VideoJob,
} from "./queue";

const oid = (id: any) => new Types.ObjectId(String(id));
const GENERIC_FAILURE = "We couldn't create your video. Your credits were returned.";

// What the user reads when the provider itself reports a failure.
const providerFailureMessage = (reason?: string) =>
  /safety|nsfw|sensitive|flagged|moderat|prohibited|policy/i.test(reason || "")
    ? "This photo or prompt was blocked by the safety filter. Your credits were returned."
    : GENERIC_FAILURE;

const sendReadyPush = async (userId: any) => {
  try {
    const token: any = await mongoose.connection.collection("fcmtokens").findOne({ userId: oid(userId) });
    if (!token?.fcmToken) return;
    await videoDeps.publish(
      "notification-sender-server",
      JSON.stringify({
        fcmToken: token.fcmToken,
        title: "Your video is ready 🎬",
        body: "Tap to watch it.",
        type: "video-generation-succeeded",
      })
    );
  } catch (e: any) {
    console.log("[video-gen] push notification failed:", e?.message);
  }
};

// Runs one generation as far as it can. Returns normally when the generation is in a final state (or was
// already). Throws FinalJobError when it must fail now, or any other error when a later retry can resume.
export const processGeneration = async (generationId: any): Promise<void> => {
  const config = videoConfig();
  let gen: any = await GenerationModel.findById(oid(generationId)).lean();
  if (!gen) return;
  if ((FINAL_STATUSES as readonly string[]).includes(gen.status)) return; // already finished: skip

  const provider = videoDeps.getProvider(gen.provider);
  const storage = videoDeps.getStorage();

  // 1) Submit, once per generation, ever.
  if (!gen.providerPredictionId) {
    // The marker is taken atomically. If it is already there, an earlier attempt reached the submit and
    // died before saving the prediction id: the provider may be working on it, so it is not sent again.
    const claimed = await GenerationModel.findOneAndUpdate(
      { _id: gen._id, status: "queued", providerPredictionId: null, submitStartedAt: null },
      { $set: { submitStartedAt: new Date() } },
      { new: true }
    ).lean();
    if (!claimed) {
      throw new FinalJobError(GENERIC_FAILURE, "An earlier attempt was interrupted during the provider submit; not submitting twice.");
    }

    let prediction;
    try {
      const image = gen.sourceImageKey
        ? await storage.imageInputForProvider(gen.sourceImageKey, gen.sourceImageMime || "image/jpeg")
        : undefined;
      prediction = await provider.submit({
        model: gen.providerModel,
        prompt: gen.prompt,
        image,
        durationSec: gen.durationSec,
        aspectRatio: gen.aspectRatio,
        resolution: config.tier.resolution,
        ...(config.tier.supportsNegativePrompt ? { negativePrompt: NEGATIVE_PROMPT } : {}),
        ...(config.tier.supportsSafetyChecker ? { safetyChecker: true } : {}),
      });
    } catch (e: any) {
      // Only a clear "no" from the provider (429/5xx answer) is safe to try again later.
      if (e instanceof ProviderError && e.retryable && !e.ambiguous) {
        await GenerationModel.updateOne({ _id: gen._id, providerPredictionId: null }, { $set: { submitStartedAt: null } });
        throw e;
      }
      throw new FinalJobError(GENERIC_FAILURE, `provider submit: ${e?.message}`);
    }

    // Saved before any polling, so a retry resumes this prediction.
    gen = await GenerationModel.findOneAndUpdate(
      { _id: gen._id, status: "queued" },
      {
        $set: {
          providerPredictionId: prediction.id,
          providerPollUrl: prediction.pollUrl || null,
          status: "processing",
          processingStartedAt: new Date(),
        },
      },
      { new: true }
    ).lean();
    if (!gen) return; // finished by someone else meanwhile
    console.log(`[video-gen] submitted generation=${gen._id} provider=${provider.name} prediction=${prediction.id}`);
  } else {
    console.log(`[video-gen] resuming generation=${gen._id} prediction=${gen.providerPredictionId}`);
  }

  // 2) Poll until the provider is done, at most `timeoutMs` after processing started.
  const prediction = { id: gen.providerPredictionId, pollUrl: gen.providerPollUrl || undefined };
  const deadline = new Date(gen.processingStartedAt || gen.createdAt).getTime() + config.timeoutMs;
  let outputUrl = "";
  for (;;) {
    if (Date.now() > deadline) {
      await provider.cancel(prediction).catch((e) => console.log(`[video-gen] cancel failed prediction=${prediction.id}: ${e?.message}`));
      throw new FinalJobError("Your video took too long to create. Your credits were returned.", `timed out after ${config.timeoutMs} ms`);
    }
    const result = await provider.poll(prediction); // a thrown error here is retried: the prediction is saved
    if (result.status === "succeeded") {
      outputUrl = result.outputUrl;
      break;
    }
    if (result.status === "failed" || result.status === "canceled") {
      throw new FinalJobError(providerFailureMessage(result.error), `provider ${result.status}: ${result.error || "no reason given"}`);
    }
    await videoDeps.sleep(config.pollIntervalMs);
  }

  // 3) Keep our own copy: the provider's URL stops working after about an hour.
  const video = await videoDeps.download(outputUrl);
  const outputKey = `generations/${String(gen.userId)}/${gen._id}_${crypto.randomBytes(12).toString("hex")}/output.mp4`;
  await storage.put(outputKey, video, "video/mp4");

  const done = await GenerationModel.findOneAndUpdate(
    { _id: gen._id, status: { $in: OPEN_STATUSES } },
    { $set: { status: "succeeded", outputKey, completedAt: new Date(), errorMessage: null } },
    { new: true }
  ).lean();
  if (!done) return;
  console.log(`[video-gen] succeeded generation=${gen._id} bytes=${video.length} ms=${Date.now() - new Date(gen.createdAt).getTime()}`);
  await sendReadyPush(gen.userId);
};

// One claimed job: run it, then finish, retry later, or fail for good (which refunds, once).
export const runVideoJob = async (job: VideoJob, workerId: string) => {
  const renew = setInterval(() => {
    renewVideoJobLock(job._id, workerId).catch((e) => console.log("[video-gen] lock renewal failed:", e?.message));
  }, JOB_LOCK_MS / 3);
  try {
    if (job.attempts > job.maxAttempts) {
      throw new FinalJobError(GENERIC_FAILURE, `gave up after ${job.maxAttempts} attempts (last error: ${job.lastError || "worker stopped"})`);
    }
    await processGeneration(job._id);
    await completeVideoJob(job._id, workerId);
  } catch (e: any) {
    const lastAttempt = job.attempts >= job.maxAttempts;
    if (e instanceof FinalJobError || lastAttempt) {
      const userMessage = e instanceof FinalJobError ? e.userMessage : GENERIC_FAILURE;
      console.error(`[video-gen] FAILED generation=${job._id} attempt=${job.attempts}/${job.maxAttempts} ${e?.message}`);
      await markGenerationFailed(job._id, userMessage, e?.message);
      await completeVideoJob(job._id, workerId);
    } else {
      const delayMs = await retryVideoJobLater(job, workerId, e?.message);
      console.error(`[video-gen] attempt ${job.attempts}/${job.maxAttempts} failed generation=${job._id}, retrying in ${delayMs} ms: ${e?.message}`);
    }
  } finally {
    clearInterval(renew);
  }
};

// Generations that are not finished but have no job (e.g. the queue collection was emptied) get one again.
export const requeueOpenGenerations = async () => {
  const open = await GenerationModel.find({ status: { $in: OPEN_STATUSES } }).select("_id").lean();
  for (const g of open) await enqueueVideoJob(g._id);
  return open.length;
};

let running: { stop: () => Promise<void> } | null = null;

export const startVideoWorker = (opts: { idleMs?: number } = {}) => {
  if (running) return running;
  const config = videoConfig();
  const workerId = `${process.pid}-${crypto.randomBytes(4).toString("hex")}`;
  const idleMs = opts.idleMs ?? 2000;
  let stopped = false;
  const active = new Set<Promise<void>>();

  const loop = async () => {
    try {
      await ensureQueueIndexes();
      const requeued = await requeueOpenGenerations();
      console.log(`[video-gen] worker ${workerId} started (concurrency ${config.workerConcurrency}, provider ${config.providerName}, open generations ${requeued})`);
    } catch (e: any) {
      console.error("[video-gen] worker startup check failed:", e?.message);
    }
    while (!stopped) {
      try {
        if (active.size >= config.workerConcurrency) {
          await Promise.race(active);
          continue;
        }
        const job = await claimVideoJob(workerId);
        if (!job) {
          await new Promise((resolve) => setTimeout(resolve, idleMs));
          continue;
        }
        const p: Promise<void> = runVideoJob(job, workerId)
          .catch((e) => console.error("[video-gen] job crashed:", e?.message))
          .finally(() => active.delete(p));
        active.add(p);
      } catch (e: any) {
        console.error("[video-gen] worker loop error:", e?.message);
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }
  };
  const loopDone = loop();

  running = {
    // Stops taking jobs. Jobs in flight keep their lock for up to a minute and are then resumed by the
    // next worker from the saved prediction.
    stop: async () => {
      stopped = true;
      await loopDone;
      running = null;
    },
  };
  return running;
};
