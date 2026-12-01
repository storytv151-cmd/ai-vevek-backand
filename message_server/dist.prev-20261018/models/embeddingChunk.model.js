"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmbeddingChunkModel = void 0;
const mongoose_1 = require("mongoose");
const embeddingChunkSchema = new mongoose_1.Schema({
    projectId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "project",
    },
    sessionId: {
        type: mongoose_1.Schema.Types.ObjectId,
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
}, { timestamps: true });
exports.EmbeddingChunkModel = (0, mongoose_1.model)("embedding_chunk", embeddingChunkSchema);
//# sourceMappingURL=embeddingChunk.model.js.map