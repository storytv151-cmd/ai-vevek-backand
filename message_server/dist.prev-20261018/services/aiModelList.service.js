"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAllAiModels = exports.deleteAiModel = exports.createAiModel = exports.updateAiModel = exports.distinctAiModelData = exports.countAiModels = exports.findAllAiModels = exports.findAiModel = void 0;
const aiModelList_model_1 = require("../models/aiModelList.model");
const apiError_1 = require("../errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const findAiModel = async ({ query, populate = [], }) => {
    try {
        const model = await aiModelList_model_1.AiModelList.findOne(query).populate(populate).lean();
        return model;
    }
    catch (error) {
        console.log("Error while finding AI model", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findAiModel = findAiModel;
const findAllAiModels = async ({ query, populate = [], select = "", sort = { sequence: 1 }, page = 1, limit = 0, }) => {
    try {
        const models = await aiModelList_model_1.AiModelList.find(query)
            .populate(populate)
            .sort(sort)
            .select(select)
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();
        return models;
    }
    catch (error) {
        console.log("Error while finding all AI models", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findAllAiModels = findAllAiModels;
const countAiModels = async ({ query, }) => {
    try {
        const count = await aiModelList_model_1.AiModelList.countDocuments(query);
        return count;
    }
    catch (error) {
        console.log("Error while counting AI models", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.countAiModels = countAiModels;
const distinctAiModelData = async ({ query, distinct, }) => {
    try {
        const data = await aiModelList_model_1.AiModelList.find(query).distinct(distinct);
        return data;
    }
    catch (error) {
        console.log("Error while getting distinct AI model data", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.distinctAiModelData = distinctAiModelData;
const updateAiModel = async ({ query, update, }) => {
    try {
        const updatedModel = await aiModelList_model_1.AiModelList.findOneAndUpdate(query, update, {
            returnDocument: "after",
        });
        return updatedModel;
    }
    catch (error) {
        console.log("Error while updating AI model", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.updateAiModel = updateAiModel;
const createAiModel = async (data) => {
    try {
        const newModel = await aiModelList_model_1.AiModelList.create(data);
        return newModel;
    }
    catch (error) {
        console.log("Error while creating AI model", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.createAiModel = createAiModel;
const deleteAiModel = async ({ query, }) => {
    try {
        const result = await aiModelList_model_1.AiModelList.deleteOne(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting AI model", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteAiModel = deleteAiModel;
const deleteAllAiModels = async ({ query, }) => {
    try {
        const result = await aiModelList_model_1.AiModelList.deleteMany(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting all AI models", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteAllAiModels = deleteAllAiModels;
//# sourceMappingURL=aiModelList.service.js.map