"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ModelTrackingModel = void 0;
const mongoose_1 = require("mongoose");
const modelTrackingSchema = new mongoose_1.Schema({
    model: {
        type: String,
        required: true,
    },
    userId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "user",
        required: true,
    },
    count: {
        type: Number,
        required: true,
    },
});
exports.ModelTrackingModel = (0, mongoose_1.model)("model_tracking", modelTrackingSchema);
//# sourceMappingURL=modelTracking.model.js.map