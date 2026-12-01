import { Schema, model } from "mongoose";
import { INews } from "../types/model.types";

const newsSchema = new Schema<INews>(
  {
    author: {
      type: String,
    },
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
    },
    content: {
      type: String,
    },
    url: {
      type: String,
      required: true,
    },
    image: {
      type: String,
    },
    source: {
      type: String,
    },
    sourceUrl: {
      type: String,
    },
    category: {
      type: String,
    },
    language: {
      type: String,
    },
    country: {
      type: String,
    },
    published_at: {
      type: String,
    },
    impressions: {
      type: Number,
      default: 0,
    },
    clicks: {
      type: Number,
      default: 0,
    },
    chatWithAI: {
      type: Number,
      default: 0,
    },
    isSaved: {
      type: Boolean,
      default: false,
    },
    isDislike: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

export const NewsModel = model<INews>("news", newsSchema);
