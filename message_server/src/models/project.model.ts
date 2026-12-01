import { Schema, model } from "mongoose";
import { IProject } from "../types/model.types";

const projectSchema = new Schema<IProject>(
  {
    sessionIds: [
      {
        type: Schema.Types.ObjectId,
        ref: "session",
      },
    ],
    pdf_urls: [
      {
        type: String,
      },
    ],
    userId: {
      type: Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    svg: {
      type: String,
      required: true,
    },
    svgColour: {
      type: String,
      required: true,
    },
    // embeddedData: [
    //   {
    //     sessionId: {
    //       type: Schema.Types.ObjectId,
    //       ref: "session",
    //     },
    //     pdf_url: {
    //       type: String,
    //     },
    //     chunks: [
    //       {
    //         text: {
    //           type: String,
    //           required: true,
    //         },
    //         embedding: {
    //           type: [Number],
    //           required: true,
    //         },
    //         order: {
    //           type: Number,
    //           required: true,
    //         },
    //       },
    //     ],
    //   },
    // ],
  },
  { timestamps: true }
);

projectSchema.index({ userId: 1 });
projectSchema.index({ sessionIds: 1 });

export const ProjectModel = model<IProject>("project", projectSchema);
