"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Template = void 0;
const mongoose_1 = require("mongoose");
const templateSchema = new mongoose_1.Schema({
    title: {
        type: String,
        required: true,
        default: "",
    },
    prompt: {
        type: String,
        required: true,
        default: "",
    },
    url: {
        type: String,
        required: true,
        default: "",
    },
    type: {
        type: String,
        required: true,
        default: "image",
    },
}, { timestamps: true, collection: "templates" });
templateSchema.index({ type: 1 });
exports.Template = (0, mongoose_1.model)("template", templateSchema);
//# sourceMappingURL=template.model.js.map