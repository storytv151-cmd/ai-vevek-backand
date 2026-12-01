import { Schema, model } from "mongoose";
import { IProfileImage } from "../types/model.types";

const profileImageSchema = new Schema<IProfileImage>(
  {
    user: { type: Schema.Types.ObjectId, ref: "user", required: true },
    url: { type: String },
    bgImage: { type: String },
  },
  {
    timestamps: true,
    collection: "profile-images",
  }
);

export const ProfileImageModel = model<IProfileImage>(
  "profile-image",
  profileImageSchema
);
