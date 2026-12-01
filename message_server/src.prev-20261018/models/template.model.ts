import { model, Schema } from "mongoose";
import { ITemplate } from "../types/model.types";

const templateSchema = new Schema<ITemplate>(
  {
    title: {
      type: String,
      required: true,
      default: "",
    },
    prompt: {
      type: String,
      required: true,
      default: "",
    },
    url: {
      type: String,
      required: true,
      default: "",
    },
    type: {
      type: String,
      required: true,
      default: "image",
    },
  },
  { timestamps: true, collection: "templates" }
);

templateSchema.index({ type: 1 });

export const Template = model<ITemplate>("template", templateSchema);
