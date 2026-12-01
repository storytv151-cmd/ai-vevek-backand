"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RatingsAndReviewsModel = void 0;
// models/ratingsAndReviews.model.ts
const mongoose_1 = require("mongoose");
const ratingsAndReviewsSchema = new mongoose_1.Schema({
    userId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "Users",
        required: true,
    },
    gptId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: "GPTs",
        required: true,
    },
    rating: {
        type: Number,
        required: true,
        min: 1,
        max: 5,
    },
    review: {
        type: String,
        required: true,
    },
}, { timestamps: true, collection: "RatingsAndReviews" });
ratingsAndReviewsSchema.index({ gptId: 1, userId: 1 }, { unique: true });
exports.RatingsAndReviewsModel = (0, mongoose_1.model)("RatingsAndReviews", ratingsAndReviewsSchema);
//# sourceMappingURL=ratingsAndReviews.model.js.map