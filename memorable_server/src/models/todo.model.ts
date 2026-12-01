import { Schema, model } from "mongoose";
import { ITodoList } from "../types/model.types";

const todoSchema = new Schema<ITodoList>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    description: [
      {
        type: String,
        // default: "",
      },
    ],
    status: {
      type: String,
      enum: ["pending", "completed"],
      // default: "pending",
    },
    sequence: {
      type: Number,
    },
  },
  { timestamps: true }
);

export const TodoModel = model<ITodoList>("todo", todoSchema);
