import mongoose, { Schema, model, Types } from "mongoose";
import { IFeedback } from "../types/model.types";

const feedback = new Schema<IFeedback>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "user",
    },
    comment: {
      type: String,
      default: "",
    },
    location: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    ipAddress: {
      type: String,
      default: "",
    },
    option1: {
      type: String,
      default: "",
    },
    option2: {
      type: String,
      default: "",
    },
    option3: {
      type: String,
      default: "",
    },
    option4: {
      type: String,
      default: "",
    },
    star: {
      type: Number,
      default: 0,
    },
    feedback: {
      type: String,
      default: "",
    },
    buildNumber: {
      type: String,
      default: "",
    },
    deviceId: {
      type: String,
      default: "",
    },
    deviceVersion: {
      type: String,
      default: "",
    },
    appVersion: {
      type: String,
      default: "",
    },
    deviceName: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

export const FeedbackModel = model<IFeedback>("feedback", feedback);
