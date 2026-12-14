import { Schema, model } from "mongoose";
import { IUser } from "../types/model.types";

const userSchema = new Schema<IUser>(
  {
    firstName: {
      type: String,
      default: "AI Learner",
    },
    lastName: {
      type: String,
      default: "",
    },
    profileImage: {
      type: Schema.Types.ObjectId,
      ref: "profile-image",
      default: null,
    },
    userRole: {
      type: String,
      enum: ["USER", "ADMIN"],
      default: "USER",
    },
    memorableLimit: {
      type: Number,
      default: 0,
    },
    messageLimit: {
      type: Number,
      default: 0,
    },
    imageLimit: {
      type: Number,
      default: 0,
    },
    // Credits for video generation (changed by message_server, one atomic update at a time).
    // No default on purpose: a user without the field has never had a balance, which is how
    // message_server knows to give the one-time starter credits.
    videoCredits: {
      type: Number,
    },
    email: {
      type: String,
    },
    password: {
      type: String,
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
    isGuestLogin: {
      type: Boolean,
      default: false,
    },
    isGoogleLogin: {
      type: Boolean,
      default: false,
    },
    isAppleLogin: {
      type: Boolean,
      default: false,
    },
    isSubscribe: {
      type: Boolean,
      default: false,
    },
    isFeedback: {
      type: Boolean,
      default: false,
    },
    isModelTrackingActive: {
      type: Boolean,
      default: false,
    },
    planType: {
      type: String,
      default: "FREE",
    },
    expireTime: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

export const UserModel = model<IUser>("user", userSchema);
