import { Schema, model, Types } from "mongoose";
import { ISavedNews } from "../types/model.types";

const savedNewsSchema = new Schema<ISavedNews>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    newsId: {
      type: Schema.Types.ObjectId,
      ref: "news",
      required: true,
    },
  },
  { timestamps: true }
);

// Collection name: "savednews" (lowercase). You can change this if you want.
export const SavedNewsModel = model<ISavedNews>("savednews", savedNewsSchema);
