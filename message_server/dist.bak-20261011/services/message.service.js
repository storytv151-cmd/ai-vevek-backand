"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAllMessages = exports.deleteMessage = exports.createMessage = exports.updateMessage = exports.countMessages = exports.distinctMessageData = exports.findAllMessages = exports.findMessage = void 0;
const message_model_1 = require("../models/message.model");
const apiError_1 = require("../errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const findMessage = async ({ query, populate = [], }) => {
    try {
        const message = await message_model_1.MessageModel.findOne(query).populate(populate).lean();
        return message;
    }
    catch (error) {
        console.log("Error while finding message", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findMessage = findMessage;
const findAllMessages = async ({ query, populate = [], select = "", sort = { createdAt: -1 }, page = 1, limit = 0, }) => {
    try {
        const messages = await message_model_1.MessageModel.find(query)
            .populate(populate)
            .sort(sort)
            .select(select)
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();
        return messages;
    }
    catch (error) {
        console.log("Error while finding all messages", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findAllMessages = findAllMessages;
const distinctMessageData = async ({ query, distinct, }) => {
    try {
        const data = await message_model_1.MessageModel.find(query)
            // .sort({ createdAt: -1 })
            .distinct(distinct);
        return data;
    }
    catch (error) {
        console.log("Error while distincting message data", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.distinctMessageData = distinctMessageData;
const countMessages = async ({ query, }) => {
    try {
        const count = await message_model_1.MessageModel.countDocuments(query);
        return count;
    }
    catch (error) {
        console.log("Error while counting messages", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.countMessages = countMessages;
const updateMessage = async ({ query, update, }) => {
    try {
        const updatedMessage = await message_model_1.MessageModel.findOneAndUpdate(query, update, {
            returnDocument: "after", // ✅ replaces { new: true }
        });
        return updatedMessage;
    }
    catch (error) {
        console.log("Error while updating message", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.updateMessage = updateMessage;
const createMessage = async (message) => {
    try {
        const newMessage = await message_model_1.MessageModel.create(message);
        return newMessage;
    }
    catch (error) {
        console.log("Error while creating message", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.createMessage = createMessage;
const deleteMessage = async ({ query, }) => {
    try {
        const result = await message_model_1.MessageModel.deleteOne(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting message", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteMessage = deleteMessage;
const deleteAllMessages = async ({ query, }) => {
    try {
        const result = await message_model_1.MessageModel.deleteMany(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting all messages", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteAllMessages = deleteAllMessages;
//# sourceMappingURL=message.service.js.map