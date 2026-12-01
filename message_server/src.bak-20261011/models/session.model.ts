import { Schema, model } from "mongoose";
import { ISession } from "../types/model.types";

const sessionSchema = new Schema<ISession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "user",
    },
    title: {
      type: String,
      default: "New Chat",
    },
    type: {
      type: String,
      default: "",
    },
    embeddings: {
      type: [Number],
      default: [],
    },
    newsId: {
      type: Schema.Types.ObjectId,
      ref: "news",
    },
    gptId: {
      type: Schema.Types.ObjectId,
      ref: "gpts",
    },
    isTempChat: {
      type: Boolean,
      default: false,
    },
    isWebSearch: {
      type: Boolean,
    },
    lastMessage: {
      type: String,
      default: "",
    },
    lastResId: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

export const SessionModel = model<ISession>("session", sessionSchema);
