import { Schema, model } from "mongoose";
import { IGPTs } from "../types/model.types";

const gptSchema = new Schema<IGPTs>(
  {
    userId: {
      type: Schema.Types.ObjectId,
    },
    imageUrl: {
      type: String,
    },
    name: {
      type: String,
    },
    description: {
      type: String,
    },
    instructions: {
      type: String,
    },
    conversationStarters: [
      {
        type: String,
        default: [],
      },
    ],
    knowledgeFiles: [
      {
        type: String,
        default: [],
      },
    ],
    recommendedModel: {
      type: String,
      default: "gpt-5-mini",
    },
    capabilities: {
      codeInterpreter: {
        type: Boolean,
        default: false,
      },
      webSearch: {
        type: Boolean,
        default: false,
      },
      dalleImages: {
        type: Boolean,
        default: false,
      },
      canvas: {
        type: Boolean,
        default: false,
      },
    },
    category: {
      type: String,
    },
    createdBy: {
      type: String,
    },
    ratings: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    ranking: {
      type: Number,
      default: 0,
      min: 0,
    },
    conversationCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    isRattingAndReview: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true, collection: "GPTs" }
);

gptSchema.index({ category: 1, createdAt: -1 });
gptSchema.index({ userId: 1 });

export const GPTsModel = model<IGPTs>("GPTs", gptSchema);
