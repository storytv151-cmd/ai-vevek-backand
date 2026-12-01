"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MessageModel = void 0;
const mongoose_1 = require("mongoose");
const messageSchema = new mongoose_1.Schema({
    sessionId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "session",
        required: true,
    },
    senderId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "user",
        required: true,
    },
    role: {
        type: String,
        required: true,
    },
    message: {
        type: String,
        // required: true,
    },
    thoughts: {
        type: String,
    },
    // Gemini grounding returns {uri, title} objects, Perplexity returns plain URLs; the app reads both.
    webUrls: {
        type: mongoose_1.Schema.Types.Mixed, // array of strings or {uri, title} objects
        default: undefined,
    },
    imageUrl: [
        {
            type: String,
            default: "",
        },
    ],
    isLike: {
        type: Boolean,
        default: null,
    },
}, { timestamps: true });
messageSchema.index({ sessionId: 1, createdAt: 1 });
messageSchema.index({ senderId: 1, role: 1, createdAt: 1 });
exports.MessageModel = (0, mongoose_1.model)("message", messageSchema);
//# sourceMappingURL=message.model.js.map