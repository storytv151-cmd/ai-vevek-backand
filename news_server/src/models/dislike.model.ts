import { Schema, model, Types } from "mongoose";
import { IDislike } from "../types/model.types";

const dislikeSchema = new Schema<IDislike>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "users",
    },
    newsId: {
      type: Schema.Types.ObjectId,
      ref: "news",
    },
  },
  { timestamps: true }
);

export const DislikeModel = model<IDislike>("dislikes", dislikeSchema);
