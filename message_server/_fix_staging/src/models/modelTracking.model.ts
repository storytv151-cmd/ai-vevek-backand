import { Schema, model } from "mongoose";
import { IModelTracking } from "../types/model.types";

const modelTrackingSchema = new Schema<IModelTracking>({
  model: {
    type: String,
    required: true,
  },
  userId: {
    type: Schema.Types.ObjectId,
    ref: "user",
    required: true,
  },
  count: {
    type: Number,
    required: true,
  },
});

modelTrackingSchema.index({ userId: 1, model: 1 }, { unique: true });

export const ModelTrackingModel = model<IModelTracking>(
  "model_tracking",
  modelTrackingSchema
);
