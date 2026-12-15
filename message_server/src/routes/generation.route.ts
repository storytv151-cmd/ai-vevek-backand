import express, { NextFunction, Response } from "express";
import multer, { MulterError } from "multer";
import { APIError } from "../errors/apiError";
import { V1AuthError, validateV1Auth } from "../middlewares/validateV1Auth";
import { Request } from "../types/request.types";
import { ASPECT_RATIOS, videoConfig } from "../services/videoGeneration/config";
import { getAvailableCredits, isUnlimitedUser } from "../services/videoGeneration/credits";
import { GenerationError } from "../services/videoGeneration/errors";
import {
  getGenerationForUser,
  listGenerationsForUser,
  serializeGeneration,
  submitVideoGeneration,
} from "../services/videoGeneration/generation.service";
import { getGenerationStorage, LOCAL_STORAGE_ROUTE, readLocalObject } from "../services/videoGeneration/storage";

// /v1/generations: asynchronous video generation.
// Every answer is { status: "success", data } or { status: "error", error: { code, message } }.

type Auth = (req: Request, res: Response, next: NextFunction) => any;


const ok = (res: Response, statusCode: number, data: any) => res.status(statusCode).json({ status: "success", data });

// One optional photo in the "image" field, at most 10 MB. Any other file field is refused.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 20 } });
const photoUpload = (req: Request, res: Response, next: NextFunction) => {
  upload.single("image")(req as any, res, (err: any) => {
    if (err instanceof MulterError) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "image must be 10 MB or smaller"
          : err.code === "LIMIT_UNEXPECTED_FILE"
          ? `Unknown file field '${err.field}'. Send the photo as 'image'.`
          : err.message;
      return next(new GenerationError(400, "VALIDATION_ERROR", message));
    }
    next(err);
  });
};

// `auth` is replaceable so the routes can be tested without the rest of the server.
export const createGenerationRouter = (auth: Auth = validateV1Auth) => {
  const router = express.Router();

  // Local development only: serves files of the temp-folder storage (never registered with real storage).
  router.get(`${LOCAL_STORAGE_ROUTE.replace("/v1/generations", "")}/*`, async (req, res, next) => {
    try {
      if (getGenerationStorage().name !== "local") return next();
      const key = (req.params as any)[0];
      const data = await readLocalObject(key);
      res.setHeader("Content-Type", key.endsWith(".mp4") ? "video/mp4" : key.endsWith(".png") ? "image/png" : key.endsWith(".webp") ? "image/webp" : "image/jpeg");
      res.send(data);
    } catch {
      res.status(404).json({ status: "error", error: { code: "NOT_FOUND", message: "File not found." } });
    }
  });

  router.post("/video", auth, photoUpload, async (req: Request, res: Response) => {
    const file = (req as any).file;
    const { generation, replayed } = await submitVideoGeneration({
      userId: req.authUser._id,
      body: req.body || {},
      file: file ? { buffer: file.buffer, mimetype: file.mimetype, size: file.size } : null,
    });
    const config = videoConfig();
    // A repeated idempotencyKey answers 200 with the existing generation; a new one is 202 (accepted, in progress).
    ok(res, replayed ? 200 : 202, {
      ...serializeGeneration(generation),
      pollAfterMs: config.pollAfterMs,
      estimatedSeconds: config.estimatedSeconds,
    });
  });

  router.get("/", auth, async (req: Request, res: Response) => {
    const { items, nextCursor } = await listGenerationsForUser(req.authUser._id, req.query as any);
    ok(res, 200, { items: items.map(serializeGeneration), nextCursor });
  });

  // What the app needs before offering a video: the balance, the price and the allowed options.
  router.get("/config", auth, async (req: Request, res: Response) => {
    const config = videoConfig();
    const unlimited = await isUnlimitedUser(req.authUser._id);
    ok(res, 200, {
      enabled: config.enabled,
      // An unlimited account pays nothing: creditCost is 0 for it, whatever its balance.
      unlimited,
      creditBalance: await getAvailableCredits(req.authUser._id),
      creditCost: unlimited ? 0 : config.creditCost,
      durationSec: config.tier.durationSec,
      aspectRatios: ASPECT_RATIOS,
      defaultAspectRatio: "16:9",
      maxPromptLength: 2000,
      maxImageBytes: 10 * 1024 * 1024,
      imageTypes: ["image/jpeg", "image/png", "image/webp"],
      limits: { submitsPerMinute: config.submitsPerMinute, videosPerDay: unlimited ? null : config.videosPerDay },
      pollAfterMs: config.pollAfterMs,
      estimatedSeconds: config.estimatedSeconds,
    });
  });

  router.get("/:id", auth, async (req: Request, res: Response) => {
    const generation = await getGenerationForUser(req.authUser._id, req.params.id);
    ok(res, 200, serializeGeneration(generation));
  });

  // Errors of these routes keep the same envelope.
  router.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof GenerationError) {
      if (err.retryAfterSec) res.setHeader("Retry-After", String(err.retryAfterSec));
      return res.status(err.statusCode).json({ status: "error", error: { code: err.code, message: err.message } });
    }
    if (err instanceof V1AuthError) {
      // Same body as before for a 401, plus `reason` so the app can tell the causes apart.
      const code = err.statusCode === 401 ? "UNAUTHORIZED" : "SERVICE_UNAVAILABLE";
      return res.status(err.statusCode).json({ status: "error", error: { code, reason: err.reason, message: err.message } });
    }
    if (err instanceof APIError) {
      const code = err.statusCode === 401 ? "UNAUTHORIZED" : err.statusCode === 403 ? "FORBIDDEN" : "REQUEST_FAILED";
      return res.status(err.statusCode).json({ status: "error", error: { code, message: err.message } });
    }
    console.error("[video-gen] unhandled route error:", err);
    res.status(500).json({ status: "error", error: { code: "INTERNAL_ERROR", message: "Something went wrong." } });
  });

  return router;
};

export const generation_router = createGenerationRouter();
