// models/ratingsAndReviews.model.ts
import { Schema, model, Types } from "mongoose";
import { IRatingsAndReviews } from "../types/model.types";

const ratingsAndReviewsSchema = new Schema<IRatingsAndReviews>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "Users",
      required: true,
    },
    gptId: {
      type: Schema.Types.ObjectId,
      ref: "GPTs",
      required: true,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    review: {
      type: String,
      required: true,
    },
  },
  { timestamps: true, collection: "RatingsAndReviews" }
);

ratingsAndReviewsSchema.index({ gptId: 1, userId: 1 }, { unique: true });

export const RatingsAndReviewsModel = model<IRatingsAndReviews>(
  "RatingsAndReviews",
  ratingsAndReviewsSchema
);
