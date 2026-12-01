"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionModel = void 0;
const mongoose_1 = require("mongoose");
const sessionSchema = new mongoose_1.Schema({
    userId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "user",
    },
    title: {
        type: String,
        default: "New Chat",
    },
    type: {
        type: String,
        default: "",
    },
    embeddings: {
        type: [Number],
        default: [],
    },
    newsId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "news",
    },
    gptId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "gpts",
    },
    isTempChat: {
        type: Boolean,
        default: false,
    },
    isWebSearch: {
        type: Boolean,
    },
    lastMessage: {
        type: String,
        default: "",
    },
    lastResId: {
        type: String,
        default: "",
    },
    // "openai" | "xai": previous_response_id is only valid with the provider that issued it.
    lastResProvider: {
        type: String,
        default: "",
    },
}, { timestamps: true });
sessionSchema.index({ userId: 1, updatedAt: -1 });
exports.SessionModel = (0, mongoose_1.model)("session", sessionSchema);
//# sourceMappingURL=session.model.js.map