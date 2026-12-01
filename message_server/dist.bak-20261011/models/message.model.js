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
    webUrls: {
        type: [String],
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
exports.MessageModel = (0, mongoose_1.model)("message", messageSchema);
//# sourceMappingURL=message.model.js.map