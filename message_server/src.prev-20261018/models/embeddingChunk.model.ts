import { Schema, model } from "mongoose";
import { IEmbeddingChunk } from "../types/model.types"; // update correct path

const embeddingChunkSchema = new Schema<IEmbeddingChunk>(
  {
    projectId: {
      type: Schema.Types.ObjectId,
      ref: "project",
    },
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: "session",
    },
    pdf_url: {
      type: String,
    },
    text: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
    },
    order: {
      type: Number,
    },
  },
  { timestamps: true }
);

export const EmbeddingChunkModel = model<IEmbeddingChunk>(
  "embedding_chunk",
  embeddingChunkSchema
);
