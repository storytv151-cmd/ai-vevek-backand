"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAllSessions = exports.deleteSession = exports.createSession = exports.updateSession = exports.countSessions = exports.findAllSessions = exports.findSession = void 0;
const session_model_1 = require("../models/session.model");
const apiError_1 = require("../errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const findSession = async ({ query, populate = [], }) => {
    try {
        const session = await session_model_1.SessionModel.findOne(query).populate(populate).lean();
        return session;
    }
    catch (error) {
        console.log("Error while finding session", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findSession = findSession;
const findAllSessions = async ({ query, populate = [], select = "", sort = { createdAt: -1 }, page = 1, limit = 0, }) => {
    try {
        const sessions = await session_model_1.SessionModel.find(query)
            .populate(populate)
            .select(select)
            .sort(sort)
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();
        return sessions;
    }
    catch (error) {
        console.log("Error while finding all sessions", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findAllSessions = findAllSessions;
const countSessions = async ({ query, }) => {
    try {
        const count = await session_model_1.SessionModel.countDocuments(query);
        return count;
    }
    catch (error) {
        console.log("Error while counting sessions", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.countSessions = countSessions;
const updateSession = async ({ query, update, }) => {
    try {
        const updatedSession = await session_model_1.SessionModel.findOneAndUpdate(query, update, {
            returnDocument: "after", // ✅ replaces { new: true }
        });
        return updatedSession;
    }
    catch (error) {
        console.log("Error while updating session", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.updateSession = updateSession;
const createSession = async (session) => {
    try {
        const newSession = await session_model_1.SessionModel.create(session);
        return newSession;
    }
    catch (error) {
        console.log("Error while creating session", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.createSession = createSession;
const deleteSession = async ({ query, }) => {
    try {
        const result = await session_model_1.SessionModel.deleteOne(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting session", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteSession = deleteSession;
const deleteAllSessions = async ({ query, }) => {
    try {
        const result = await session_model_1.SessionModel.deleteMany(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting all sessions", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteAllSessions = deleteAllSessions;
//# sourceMappingURL=session.service.js.map