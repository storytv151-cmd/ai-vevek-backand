"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ImageModel = void 0;
const mongoose_1 = require("mongoose");
const imageSchema = new mongoose_1.Schema({
    description: {
        type: String,
        default: "",
    },
    title: {
        type: String,
        default: "",
    },
    user: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "user",
    },
    url: {
        type: String,
    },
    userText: {
        type: String,
    },
}, { timestamps: true });
exports.ImageModel = (0, mongoose_1.model)("image", imageSchema);
//# sourceMappingURL=image.model.js.map