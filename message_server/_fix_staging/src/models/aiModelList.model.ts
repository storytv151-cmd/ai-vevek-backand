import { model, Schema, Types } from "mongoose";
import { IAiModelList } from "../types/model.types";

const aiModelList = new Schema<IAiModelList>(
  {
    title: {
      type: String,
      default: "",
    },
    description: {
      type: String,
      default: "",
    },
    modelName: {
      type: String,
      default: "",
    },
    url: {
      type: String,
      default: "",
    },
    isImageUpload: {
      type: Boolean,
      default: false,
    },
    isModelLock: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    sequence: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true, collection: "model-list" }
);

export const AiModelList = model<IAiModelList>("model-list", aiModelList);
