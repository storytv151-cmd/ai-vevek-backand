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
    webUrls: {
      type: [String],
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

export const MessageModel = model<IMessage>("message", messageSchema);
