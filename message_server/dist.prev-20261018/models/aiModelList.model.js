"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiModelList = void 0;
const mongoose_1 = require("mongoose");
const aiModelList = new mongoose_1.Schema({
    title: {
        type: String,
        default: "",
    },
    description: {
        type: String,
        default: "",
    },
    modelName: {
        type: String,
        default: "",
    },
    url: {
        type: String,
        default: "",
    },
    isImageUpload: {
        type: Boolean,
        default: false,
    },
    isModelLock: {
        type: Boolean,
        default: false,
    },
    isActive: {
        type: Boolean,
        default: true,
    },
    sequence: {
        type: Number,
        default: 0,
    },
}, { timestamps: true, collection: "model-list" });
exports.AiModelList = (0, mongoose_1.model)("model-list", aiModelList);
//# sourceMappingURL=aiModelList.model.js.map