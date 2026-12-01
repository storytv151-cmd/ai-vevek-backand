import { Schema, model } from "mongoose";
import { IMessage } from "../types/model.types";

const messageSchema = new Schema<IMessage>(
  {
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: "session",
      required: true,
    },
    senderId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    role: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      // required: true,
    },
    thoughts: {
      type: String,
    },
    // Gemini grounding returns {uri, title} objects, Perplexity returns plain URLs; the app reads both.
    webUrls: {
      type: Schema.Types.Mixed, // array of strings or {uri, title} objects
      default: undefined,
    },
    imageUrl: [
      {
        type: String,
        default: "",
      },
    ],
    isLike: {
      type: Boolean,
      default: null,
    },
  },
  { timestamps: true }
);

messageSchema.index({ sessionId: 1, createdAt: 1 });
messageSchema.index({ senderId: 1, role: 1, createdAt: 1 });

export const MessageModel = model<IMessage>("message", messageSchema);
