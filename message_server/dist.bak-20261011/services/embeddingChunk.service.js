"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAllEmbeddingChunks = exports.deleteEmbeddingChunk = exports.createEmbeddingChunk = exports.updateEmbeddingChunk = exports.countEmbeddingChunks = exports.findAllEmbeddingChunks = exports.findEmbeddingChunk = void 0;
const embeddingChunk_model_1 = require("../models/embeddingChunk.model");
const apiError_1 = require("../errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const findEmbeddingChunk = async ({ query, populate = [], }) => {
    try {
        const chunk = await embeddingChunk_model_1.EmbeddingChunkModel.findOne(query)
            .populate(populate)
            .lean();
        return chunk;
    }
    catch (error) {
        console.log("Error while finding embedding chunk", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findEmbeddingChunk = findEmbeddingChunk;
const findAllEmbeddingChunks = async ({ query, populate = [], select = "", sort = { order: 1 }, page = 1, limit = 0, }) => {
    try {
        const chunks = await embeddingChunk_model_1.EmbeddingChunkModel.find(query)
            .populate(populate)
            .sort(sort)
            .select(select)
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();
        return chunks;
    }
    catch (error) {
        console.log("Error while finding all embedding chunks", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findAllEmbeddingChunks = findAllEmbeddingChunks;
const countEmbeddingChunks = async ({ query, }) => {
    try {
        const count = await embeddingChunk_model_1.EmbeddingChunkModel.countDocuments(query);
        return count;
    }
    catch (error) {
        console.log("Error while counting embedding chunks", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.countEmbeddingChunks = countEmbeddingChunks;
const updateEmbeddingChunk = async ({ query, update, }) => {
    try {
        const updated = await embeddingChunk_model_1.EmbeddingChunkModel.findOneAndUpdate(query, update, {
            returnDocument: "after",
        });
        return updated;
    }
    catch (error) {
        console.log("Error while updating embedding chunk", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.updateEmbeddingChunk = updateEmbeddingChunk;
const createEmbeddingChunk = async (chunk) => {
    try {
        const newChunk = await embeddingChunk_model_1.EmbeddingChunkModel.create(chunk);
        return newChunk;
    }
    catch (error) {
        console.log("Error while creating embedding chunk", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.createEmbeddingChunk = createEmbeddingChunk;
const deleteEmbeddingChunk = async ({ query, }) => {
    try {
        const result = await embeddingChunk_model_1.EmbeddingChunkModel.deleteOne(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting embedding chunk", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteEmbeddingChunk = deleteEmbeddingChunk;
const deleteAllEmbeddingChunks = async ({ query, }) => {
    try {
        const result = await embeddingChunk_model_1.EmbeddingChunkModel.deleteMany(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting all embedding chunks", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteAllEmbeddingChunks = deleteAllEmbeddingChunks;
//# sourceMappingURL=embeddingChunk.service.js.map