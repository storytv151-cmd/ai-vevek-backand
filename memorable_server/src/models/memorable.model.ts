import { Schema, model } from "mongoose";
import { IMemorable } from "../types/model.types";

const memorableSchema = new Schema<IMemorable>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    utcTime: {
      type: String,
      required: true,
    },
    expiryTime: {
      type: String,
    },
    category: {
      type: String,
      default: "",
    },
    type: {
      recurringType: {
        type: String,
        enum: ["one-time", "recurring"],
        default: "one-time",
      },
      value: {
        type: String,
        enum: ["daily", "weekly", "monthly", "yearly"],
        default: "daily",
      },
    },
    status: {
      type: String,
      enum: ["active", "completed", "deleted"],
      default: "active", // active, completed, deleted
    },
  },
  { timestamps: true }
);

export const MemorableModel = model<IMemorable>("memorable", memorableSchema);
