import { Schema, model } from "mongoose";
import { IArchivedSession } from "../types/model.types";

const archiveSchema = new Schema<IArchivedSession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "user",
    },
    sessionId: [
      {
        type: Schema.Types.ObjectId,
        ref: "session",
      },
    ],
  },
  { timestamps: true }
);

archiveSchema.index({ userId: 1 }, { unique: true });

export const ArchiveModel = model<IArchivedSession>("archive", archiveSchema);
