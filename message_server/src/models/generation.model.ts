import { model, Schema } from "mongoose";

// One asynchronous media generation (today: kind "video"). The prompt is kept for the worker and for
// support; it is never returned by the API.
const generationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "user", required: true },
    kind: { type: String, enum: ["video"], default: "video", required: true },
    status: {
      type: String,
      enum: ["queued", "processing", "succeeded", "failed", "canceled"],
      default: "queued",
      required: true,
    },
    // template | text | photo
    mode: { type: String, required: true },
    templateId: { type: Schema.Types.ObjectId, ref: "template", default: null },
    prompt: { type: String, required: true },
    sourceImageKey: { type: String, default: null },
    sourceImageMime: { type: String, default: null },
    outputKey: { type: String, default: null },
    durationSec: { type: Number, required: true },
    aspectRatio: { type: String, required: true },

    creditCost: { type: Number, required: true, default: 0 },
    creditsRefunded: { type: Boolean, default: false },
    costUsd: { type: Number, required: true, default: 0 },

    provider: { type: String, required: true }, // gemini | mock (older: replicate)
    providerModel: { type: String, required: true },
    tier: { type: String, required: true },
    providerPredictionId: { type: String, default: null },
    providerPollUrl: { type: String, default: null },
    // Set just before the one and only provider submit, so a retry can tell that it may already have happened.
    submitStartedAt: { type: Date, default: null },
    processingStartedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },

    errorMessage: { type: String, default: null }, // safe to show to the user
    errorDetail: { type: String, default: null }, // internal
    idempotencyKey: { type: String },
  },
  { timestamps: true, collection: "generations" }
);

generationSchema.index({ userId: 1, kind: 1, _id: -1 });
generationSchema.index({ userId: 1, createdAt: -1 });
// The same key from the same user is one generation.
generationSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);

export const GenerationModel = model("generation", generationSchema);
