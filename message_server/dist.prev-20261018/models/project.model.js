"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProjectModel = void 0;
const mongoose_1 = require("mongoose");
const projectSchema = new mongoose_1.Schema({
    sessionIds: [
        {
            type: mongoose_1.Schema.Types.ObjectId,
            ref: "session",
        },
    ],
    pdf_urls: [
        {
            type: String,
        },
    ],
    userId: {
        type: mongoose_1.Schema.Types.ObjectId,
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
}, { timestamps: true });
projectSchema.index({ userId: 1 });
projectSchema.index({ sessionIds: 1 });
exports.ProjectModel = (0, mongoose_1.model)("project", projectSchema);
//# sourceMappingURL=project.model.js.map