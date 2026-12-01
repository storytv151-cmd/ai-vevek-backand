"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAllGPTs = exports.deleteGPTs = exports.createGPTs = exports.updateGPTs = exports.countGPTs = exports.distinctGPTs = exports.findAllGPTs = exports.findGPTs = void 0;
const GPTs_model_1 = require("../models/GPTs.model");
const apiError_1 = require("../errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const findGPTs = async ({ query, populate = [], }) => {
    try {
        const gpt = await GPTs_model_1.GPTsModel.findOne(query).populate(populate).lean();
        return gpt;
    }
    catch (error) {
        console.log("Error while finding GPT", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findGPTs = findGPTs;
const findAllGPTs = async ({ query, populate = [], select = "", sort = { createdAt: -1 }, page = 1, limit = 0, }) => {
    try {
        const gpts = await GPTs_model_1.GPTsModel.find(query)
            .populate(populate)
            .sort(sort)
            .select(select)
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();
        return gpts;
    }
    catch (error) {
        console.log("Error while finding all GPTs", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findAllGPTs = findAllGPTs;
const distinctGPTs = async ({ query, field, }) => {
    try {
        const distinctValues = await GPTs_model_1.GPTsModel.distinct(field, query);
        return distinctValues;
    }
    catch (error) {
        console.log("Error while getting distinct GPTs", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.distinctGPTs = distinctGPTs;
const countGPTs = async ({ query }) => {
    try {
        const count = await GPTs_model_1.GPTsModel.countDocuments(query);
        return count;
    }
    catch (error) {
        console.log("Error while counting GPTs", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.countGPTs = countGPTs;
const updateGPTs = async ({ query, update, }) => {
    try {
        const updatedGPT = await GPTs_model_1.GPTsModel.findOneAndUpdate(query, update, {
            returnDocument: "after", // ✅ replaces { new: true }
        });
        return updatedGPT;
    }
    catch (error) {
        console.log("Error while updating GPT", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.updateGPTs = updateGPTs;
const createGPTs = async (gpt) => {
    try {
        const newGPT = await GPTs_model_1.GPTsModel.create(gpt);
        return newGPT;
    }
    catch (error) {
        console.log("Error while creating GPT", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.createGPTs = createGPTs;
const deleteGPTs = async ({ query }) => {
    try {
        const result = await GPTs_model_1.GPTsModel.deleteOne(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting GPT", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteGPTs = deleteGPTs;
const deleteAllGPTs = async ({ query, }) => {
    try {
        const result = await GPTs_model_1.GPTsModel.deleteMany(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting all GPTs", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteAllGPTs = deleteAllGPTs;
//# sourceMappingURL=GPTs.service.js.map