"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAllMessages = exports.deleteMessage = exports.saveMessagesIdempotent = exports.createMessage = exports.updateMessage = exports.countMessages = exports.distinctMessageData = exports.findAllMessages = exports.findMessage = void 0;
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
// Turns a Redis cache entry into a Message document.
const toMessageDoc = (m) => {
    const doc = { ...m };
    delete doc.isMessageStored;
    if (doc.thought && !doc.thoughts)
        doc.thoughts = doc.thought; // payload key is "thought", schema field is "thoughts"
    delete doc.thought;
    if (doc.webUrls != null && !Array.isArray(doc.webUrls))
        doc.webUrls = doc.webUrls ? [doc.webUrls] : [];
    if (doc.imageUrl != null && !Array.isArray(doc.imageUrl))
        doc.imageUrl = doc.imageUrl ? [doc.imageUrl] : [];
    return doc;
};
// Saves a batch from the Redis write-behind cache. Every doc must carry its _id, so a retry after a
// partial insert skips what is already saved (E11000) instead of inserting it again. A doc that fails
// validation is logged and skipped, so one bad message can't block the rest of the session forever.
const saveMessagesIdempotent = async (messages) => {
    const valid = [];
    for (const m of messages) {
        const doc = new message_model_1.MessageModel(toMessageDoc(m));
        const invalid = doc.validateSync();
        if (invalid) {
            console.log(`Skipping invalid message ${m?._id} of session ${m?.sessionId}:`, invalid.message);
            continue;
        }
        valid.push(doc.toObject());
    }
    if (valid.length === 0)
        return 0;
    try {
        const result = await message_model_1.MessageModel.bulkWrite(
        // timestamps: false keeps the cached createdAt (message order) instead of stamping "now".
        valid.map((doc) => ({
            replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true, timestamps: false },
        })), { ordered: false });
        return (result.upsertedCount || 0) + (result.modifiedCount || 0);
    }
    catch (error) {
        const writeErrors = error?.writeErrors || error?.result?.result?.writeErrors || [];
        // With per-document errors decide on all of them (error.code is only the first one's code).
        const onlyDuplicates = writeErrors.length > 0
            ? writeErrors.every((e) => (e?.code ?? e?.err?.code) === 11000)
            : error?.code === 11000;
        if (onlyDuplicates)
            return valid.length - writeErrors.length;
        throw error;
    }
};
exports.saveMessagesIdempotent = saveMessagesIdempotent;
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