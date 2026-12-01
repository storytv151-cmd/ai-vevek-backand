import { Schema, model } from "mongoose";
import { IUser } from "../types/model.types";

const deletedUserSchema = new Schema<IUser>(
  {
    past_id: {
      type: String,
      unique: true,
    },
    firstName: {
      type: String,
    },
    lastName: {
      type: String,
    },
    profileImage: {
      type: Schema.Types.ObjectId,
      ref: "image",
    },
    userRole: {
      type: String,
      enum: ["USER", "ADMIN"],
      default: "USER",
    },
    deviceId: {
      type: String,
    },
    deviceType: {
      type: String,
    },
    firebaseUserId: {
      type: String,
    },
    isGoogleLogin: {
      type: Boolean,
    },
    isAppleLogin: {
      type: Boolean,
    },
    isSubscribe: {
      type: Boolean,
    },
    expireTime: {
      type: String,
    },
  },
  { timestamps: true }
);

export const DeletedUserModel = model<IUser>("deleteduser", deletedUserSchema);
