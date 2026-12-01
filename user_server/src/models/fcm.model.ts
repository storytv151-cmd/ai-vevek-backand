import { Schema, model } from "mongoose";
import { IFCMToken } from "../types/model.types";

const fcmSchema = new Schema<IFCMToken>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "user", required: true },
    fcmToken: { type: String, required: true },
  },
  {
    timestamps: true,
  }
);

export const FCMTokenModel = model<IFCMToken>("fcmToken", fcmSchema);
