import { Schema, model } from "mongoose";
import { IImage } from "../types/model.types";

const imageSchema = new Schema<IImage>(
  {
    description: {
      type: String,
      default: "",
    },
    title: {
      type: String,
      default: "",
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: "user",
    },
    url: {
      type: String,
    },
    userText: {
      type: String,
    },
  },
  { timestamps: true }
);

export const ImageModel = model<IImage>("image", imageSchema);
