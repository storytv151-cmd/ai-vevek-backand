import crypto from "crypto";
import Joi from "joi";
import { Types } from "mongoose";
import { GenerationModel } from "../../models/generation.model";
import { Template } from "../../models/template.model";
import {
  ASPECT_RATIOS,
  DEFAULT_MOTION_PROMPT,
  OPEN_STATUSES,
  PROMPT_SAFETY_SUFFIX,
  videoConfig,
} from "./config";
import { addCredits, deductCredits, ensureStarterCredits, isUnlimitedUser, refundGenerationOnce } from "./credits";
import { videoDeps } from "./deps";
import { GenerationError } from "./errors";

const isObjectId = (v: any) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
const oid = (id: any) => new Types.ObjectId(String(id));

// What the API returns for a generation. The prompt (the user's or the template's) is never part of it.
export const serializeGeneration = (g: any) => {
  const storage = videoDeps.getStorage();
  return {
    id: String(g._id),
    kind: g.kind,
    status: g.status,
    templateId: g.templateId ? String(g.templateId) : null,
    outputUrl: g.status === "succeeded" && g.outputKey ? storage.publicUrl(g.outputKey) : null,
    thumbnailUrl: g.sourceImageKey ? storage.publicUrl(g.sourceImageKey) : null,
    durationSec: g.durationSec,
    aspectRatio: g.aspectRatio,
    creditCost: g.creditCost,
    errorMessage: g.status === "failed" || g.status === "canceled" ? g.errorMessage || "Video generation failed." : null,
    createdAt: g.createdAt,
  };
};

// Only these fields are accepted. Model, tier and credit cost are decided by the server.
const submitSchema = Joi.object({
  prompt: Joi.string().trim().max(2000).allow(""),
  templateId: Joi.string().trim().allow(""),
  durationSec: Joi.number().integer(),
  aspectRatio: Joi.string().valid(...ASPECT_RATIOS),
  idempotencyKey: Joi.string().trim().min(8).max(128),
}).unknown(false);

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// The type of the bytes themselves; the client's Content-Type is not trusted.
const sniffImage = (b: Buffer): string | null => {
  if (!b || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
};

const startOfUtcDay = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

export const markGenerationFailed = async (generationId: any, userMessage: string, detail?: string) => {
  const g = await GenerationModel.findOneAndUpdate(
    { _id: oid(generationId), status: { $in: OPEN_STATUSES } },
    {
      $set: {
        status: "failed",
        errorMessage: userMessage,
        errorDetail: detail ? String(detail).slice(0, 2000) : null,
        completedAt: new Date(),
      },
    },
    { new: true }
  ).lean();
  // Also when it had already failed (a crash between the two updates): the refund guard makes this a
  // no-op unless the refund is still owed. A generation that succeeded is left alone.
  await refundGenerationOnce(generationId);
  return g;
};

type SubmitArgs = {
  userId: any;
  body: Record<string, any>;
  file?: { buffer: Buffer; mimetype?: string; size?: number } | null;
};

export const submitVideoGeneration = async ({ userId, body, file }: SubmitArgs) => {
  const config = videoConfig();
  if (!config.enabled) {
    throw new GenerationError(503, "VIDEO_GENERATION_DISABLED", "Video generation is unavailable right now.");
  }

  // 1) Validate.
  const { value, error } = submitSchema.validate(body || {}, { abortEarly: true, convert: true });
  if (error) throw new GenerationError(400, "VALIDATION_ERROR", error.details[0].message.replace(/"/g, "'"));
  const prompt: string = value.prompt || "";
  const templateId: string = value.templateId || "";
  const aspectRatio: string = value.aspectRatio || "16:9";
  const idempotencyKey: string | undefined = value.idempotencyKey || undefined;
  if (value.durationSec !== undefined && value.durationSec !== config.tier.durationSec) {
    throw new GenerationError(400, "VALIDATION_ERROR", `durationSec must be ${config.tier.durationSec}`);
  }
  if (templateId && !isObjectId(templateId)) {
    throw new GenerationError(404, "TEMPLATE_NOT_FOUND", "Template not found.");
  }

  let imageMime: string | null = null;
  if (file) {
    imageMime = sniffImage(file.buffer);
    if (!imageMime) throw new GenerationError(400, "VALIDATION_ERROR", "image must be a JPEG, PNG or WebP file");
  }

  if (!templateId && !prompt && !file) {
    throw new GenerationError(400, "VALIDATION_ERROR", "Send a photo, a prompt or a templateId.");
  }

  // The same key from the same user is the same generation: no second charge, no second video.
  if (idempotencyKey) {
    const existing = await GenerationModel.findOne({ userId: oid(userId), idempotencyKey }).lean();
    if (existing) return { generation: existing, replayed: true };
  }

  // The prompt that goes to the provider, chosen on the server.
  let mode: "template" | "text" | "photo";
  let basePrompt: string;
  if (templateId) {
    if (!file) throw new GenerationError(400, "PHOTO_REQUIRED", "This template needs a photo.");
    const template: any = await Template.findById(templateId).lean();
    if (!template || !template.prompt) throw new GenerationError(404, "TEMPLATE_NOT_FOUND", "Template not found.");
    mode = "template";
    basePrompt = template.prompt;
  } else if (prompt) {
    mode = file ? "photo" : "text";
    basePrompt = prompt;
  } else {
    mode = "photo";
    basePrompt = DEFAULT_MOTION_PROMPT;
  }
  const finalPrompt = `${basePrompt.trim()}${PROMPT_SAFETY_SUFFIX}`;

  // Limits: 5 submits a minute, 20 videos a day.
  const { count, resetInSec } = await videoDeps.countSubmit(String(userId));
  if (count > config.submitsPerMinute) {
    throw new GenerationError(429, "RATE_LIMITED", "Too many requests. Please wait a minute.", Math.max(1, resetInSec));
  }
  const today = await GenerationModel.countDocuments({ userId: oid(userId), kind: "video", createdAt: { $gte: startOfUtcDay() } });
  // Accounts in VIDEO_UNLIMITED_EMAILS pay no credits and have no daily limit (the per-minute limit stays).
  const unlimited = await isUnlimitedUser(userId);
  const creditCost = unlimited ? 0 : config.creditCost;
  if (!unlimited && today >= config.videosPerDay) {
    const secondsLeft = Math.ceil((startOfUtcDay().getTime() + 24 * 3600 * 1000 - Date.now()) / 1000);
    throw new GenerationError(429, "DAILY_LIMIT_REACHED", `You can create ${config.videosPerDay} videos a day. Please try again tomorrow.`, secondsLeft);
  }

  // 2) Source photo to storage.
  const generationId = new Types.ObjectId();
  let sourceImageKey: string | null = null;
  if (file) {
    sourceImageKey = `generations/${String(userId)}/${generationId}_${crypto.randomBytes(12).toString("hex")}/source.${IMAGE_TYPES[imageMime]}`;
    try {
      await videoDeps.getStorage().put(sourceImageKey, file.buffer, imageMime);
    } catch (e: any) {
      console.error(`[video-gen] source upload failed user=${userId}: ${e?.message}`);
      throw new GenerationError(503, "STORAGE_UNAVAILABLE", "We couldn't save your photo. Please try again.");
    }
  }

  // 3) Credits: one conditional update, so two requests can never spend the same credit.
  if (!unlimited) await ensureStarterCredits(userId);
  if (!(await deductCredits(userId, creditCost))) {
    throw new GenerationError(402, "INSUFFICIENT_CREDITS", "You don't have enough credits for a video.");
  }

  // 4) The generation record. From here on, any failure gives the credits back.
  let generation: any;
  try {
    generation = (
      await GenerationModel.create({
        _id: generationId,
        userId: oid(userId),
        kind: "video",
        status: "queued",
        mode,
        templateId: templateId ? oid(templateId) : null,
        prompt: finalPrompt,
        sourceImageKey,
        sourceImageMime: imageMime,
        durationSec: config.tier.durationSec,
        aspectRatio,
        creditCost,
        creditsRefunded: false,
        costUsd: config.costUsd,
        provider: config.providerName,
        providerModel: config.tier.model,
        tier: config.tierName,
        ...(idempotencyKey ? { idempotencyKey } : {}),
      })
    ).toObject();
  } catch (e: any) {
    // No record exists to carry the refund flag, so the credits go straight back.
    await addCredits(userId, creditCost);
    if (e?.code === 11000 && idempotencyKey) {
      // The same key arrived twice at the same moment: the other request made the generation.
      const existing = await GenerationModel.findOne({ userId: oid(userId), idempotencyKey }).lean();
      if (existing) return { generation: existing, replayed: true };
    }
    console.error(`[video-gen] could not create the generation user=${userId}: ${e?.message}`);
    throw new GenerationError(500, "INTERNAL_ERROR", "Could not start the video. Your credits were returned.");
  }

  // 5) The job. Its id is the generation id.
  try {
    await videoDeps.enqueue(generationId);
  } catch (e: any) {
    console.error(`[video-gen] enqueue failed generation=${generationId}: ${e?.message}`);
    await markGenerationFailed(generationId, "Could not start the video. Your credits were returned.", `enqueue: ${e?.message}`);
    throw new GenerationError(503, "QUEUE_UNAVAILABLE", "Could not start the video. Your credits were returned.");
  }

  console.log(
    `[video-gen] queued generation=${generationId} user=${userId} mode=${mode} provider=${config.providerName} tier=${config.tierName} credits=${creditCost}${unlimited ? " (unlimited account)" : ""}`
  );
  return { generation, replayed: false };
};

export const getGenerationForUser = async (userId: any, id: string) => {
  const g = isObjectId(id) ? await GenerationModel.findOne({ _id: oid(id), userId: oid(userId) }).lean() : null;
  // Someone else's generation looks exactly like one that does not exist.
  if (!g) throw new GenerationError(404, "GENERATION_NOT_FOUND", "Generation not found.");
  return g;
};

export const listGenerationsForUser = async (userId: any, query: Record<string, any>) => {
  const kind = query.kind === undefined || query.kind === "" ? "video" : query.kind;
  if (kind !== "video") throw new GenerationError(400, "VALIDATION_ERROR", "kind must be 'video'");
  const limit = query.limit === undefined || query.limit === "" ? 20 : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new GenerationError(400, "VALIDATION_ERROR", "limit must be between 1 and 50");
  }
  const filter: any = { userId: oid(userId), kind };
  if (query.cursor !== undefined && query.cursor !== "") {
    if (!isObjectId(query.cursor)) throw new GenerationError(400, "VALIDATION_ERROR", "cursor is not valid");
    filter._id = { $lt: oid(query.cursor) };
  }
  // Newest first; ObjectIds are ordered by creation time, so the last id is the cursor.
  const rows = await GenerationModel.find(filter).sort({ _id: -1 }).limit(limit + 1).lean();
  const items = rows.slice(0, limit);
  return {
    items,
    nextCursor: rows.length > limit ? String(items[items.length - 1]._id) : null,
  };
};
