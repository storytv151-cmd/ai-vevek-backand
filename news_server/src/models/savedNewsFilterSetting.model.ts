import { Schema, model, Types } from "mongoose";
import { ISavedNewsFilterSetting } from "../types/model.types";

const savedNewsFilterSettingSchema = new Schema<ISavedNewsFilterSetting>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "users",
      required: true,
    },
    saved: [
      {
        type: String,
        required: true,
      },
    ],
  },
  { timestamps: true }
);

export const SavedNewsFilterSettingModel = model<ISavedNewsFilterSetting>(
  "savedNewsFilterSettings",
  savedNewsFilterSettingSchema
);
