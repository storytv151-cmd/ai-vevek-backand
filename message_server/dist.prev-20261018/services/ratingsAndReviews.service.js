"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAllRatingsAndReviews = exports.deleteRatingAndReview = exports.createRatingAndReview = exports.updateRatingAndReview = exports.countRatingsAndReviews = exports.findAllRatingsAndReviews = exports.findRatingAndReview = void 0;
const ratingsAndReviews_model_1 = require("../models/ratingsAndReviews.model");
const apiError_1 = require("../errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const findRatingAndReview = async ({ query, populate = [], }) => {
    try {
        const doc = await ratingsAndReviews_model_1.RatingsAndReviewsModel.findOne(query)
            .populate(populate)
            .lean();
        return doc;
    }
    catch (error) {
        console.log("Error while finding rating/review", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findRatingAndReview = findRatingAndReview;
const findAllRatingsAndReviews = async ({ query, populate = [], select = "", sort = { createdAt: -1 }, page = 1, limit = 0, }) => {
    try {
        const docs = await ratingsAndReviews_model_1.RatingsAndReviewsModel.find(query)
            .populate(populate)
            .sort(sort)
            .select(select)
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();
        return docs;
    }
    catch (error) {
        console.log("Error while finding all ratings/reviews", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findAllRatingsAndReviews = findAllRatingsAndReviews;
const countRatingsAndReviews = async ({ query, }) => {
    try {
        const count = await ratingsAndReviews_model_1.RatingsAndReviewsModel.countDocuments(query);
        return count;
    }
    catch (error) {
        console.log("Error while counting ratings/reviews", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.countRatingsAndReviews = countRatingsAndReviews;
const updateRatingAndReview = async ({ query, update, }) => {
    try {
        const updatedDoc = await ratingsAndReviews_model_1.RatingsAndReviewsModel.findOneAndUpdate(query, update, { returnDocument: "after" });
        return updatedDoc;
    }
    catch (error) {
        console.log("Error while updating rating/review", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.updateRatingAndReview = updateRatingAndReview;
const createRatingAndReview = async (ratingAndReview) => {
    try {
        const newDoc = await ratingsAndReviews_model_1.RatingsAndReviewsModel.create(ratingAndReview);
        return newDoc;
    }
    catch (error) {
        console.log("Error while creating rating/review", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.createRatingAndReview = createRatingAndReview;
const deleteRatingAndReview = async ({ query, }) => {
    try {
        const result = await ratingsAndReviews_model_1.RatingsAndReviewsModel.deleteOne(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting rating/review", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteRatingAndReview = deleteRatingAndReview;
const deleteAllRatingsAndReviews = async ({ query, }) => {
    try {
        const result = await ratingsAndReviews_model_1.RatingsAndReviewsModel.deleteMany(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting all ratings/reviews", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteAllRatingsAndReviews = deleteAllRatingsAndReviews;
//# sourceMappingURL=ratingsAndReviews.service.js.map