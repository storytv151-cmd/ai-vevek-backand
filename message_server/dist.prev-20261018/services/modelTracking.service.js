"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAllModelTracking = exports.deleteModelTracking = exports.resetAllModelTracking = exports.updateModelTracking = exports.createModelTracking = exports.findAllModelTracking = exports.findModelTracking = void 0;
const modelTracking_model_1 = require("../models/modelTracking.model");
const apiError_1 = require("../errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const findModelTracking = async ({ query, populate = [], }) => {
    try {
        return await modelTracking_model_1.ModelTrackingModel.findOne(query).populate(populate).lean();
    }
    catch (error) {
        console.log("Error finding model tracking", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findModelTracking = findModelTracking;
const findAllModelTracking = async ({ query, populate = [], select = "", sort = { createdAt: -1 }, page = 1, limit = 0, }) => {
    try {
        return await modelTracking_model_1.ModelTrackingModel.find(query)
            .populate(populate)
            .select(select)
            .sort(sort)
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();
    }
    catch (error) {
        console.log("Error finding model trackings", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findAllModelTracking = findAllModelTracking;
const createModelTracking = async (payload) => {
    try {
        return await modelTracking_model_1.ModelTrackingModel.create(payload);
    }
    catch (error) {
        console.log("Error creating model tracking", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.createModelTracking = createModelTracking;
const updateModelTracking = async ({ query, update, }) => {
    try {
        return await modelTracking_model_1.ModelTrackingModel.findOneAndUpdate(query, update, {
            returnDocument: "after",
        });
    }
    catch (error) {
        console.log("Error updating model tracking", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.updateModelTracking = updateModelTracking;
// Daily reset: every user's counters, not just the first matching document.
const resetAllModelTracking = async () => {
    try {
        return await modelTracking_model_1.ModelTrackingModel.updateMany({}, { $set: { count: 0 } });
    }
    catch (error) {
        console.log("Error resetting model tracking", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.resetAllModelTracking = resetAllModelTracking;
const deleteModelTracking = async ({ query, }) => {
    try {
        return await modelTracking_model_1.ModelTrackingModel.deleteOne(query);
    }
    catch (error) {
        console.log("Error deleting model tracking", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteModelTracking = deleteModelTracking;
const deleteAllModelTracking = async ({ query, }) => {
    try {
        return await modelTracking_model_1.ModelTrackingModel.deleteMany(query);
    }
    catch (error) {
        console.log("Error deleting model tracking records", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteAllModelTracking = deleteAllModelTracking;
//# sourceMappingURL=modelTracking.service.js.map