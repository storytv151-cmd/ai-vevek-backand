import { Schema, model } from "mongoose";
import { IRequestForFeature } from "../types/model.types";

const requestForFeatureSchema = new Schema<IRequestForFeature>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

export const RequestForFeatureModel = model<IRequestForFeature>(
  "requestforfeature",
  requestForFeatureSchema
);
