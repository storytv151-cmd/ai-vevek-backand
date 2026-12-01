"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchArchivedSessionsController = exports.searchSessionsController = exports.removeFromArchivedController = exports.addOnArchivedController = exports.getAllArchivedSessionsController = exports.deleteAllSessionController = exports.deleteSessionController = exports.updateSessionController = exports.getAllSessionsController = exports.createSessionController = void 0;
const http_status_codes_1 = require("http-status-codes");
const session_service_1 = require("../../services/session.service");
const project_service_1 = require("../../services/project.service");
const message_service_1 = require("../../services/message.service");
const archive_service_1 = require("../../services/archive.service");
const axios_1 = __importDefault(require("axios"));
const createSessionController = async (req, res) => {
    try {
        const user = req.authUser;
        // console.log(user);
        let payload = req.body;
        const session = await (0, session_service_1.createSession)({ ...payload, userId: user._id });
        res.status(http_status_codes_1.StatusCodes.CREATED).json(session);
    }
    catch (error) {
        console.log("Error while creating session", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.createSessionController = createSessionController;
const getAllSessionsController = async (req, res) => {
    try {
        const user = req.authUser;
        let allIds = await (0, project_service_1.distinctProjectData)({
            query: { userId: user._id },
            distinct: "sessionIds",
        });
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 0;
        let archive = await (0, archive_service_1.findArchive)({ query: { userId: user._id } });
        const sessions = await (0, session_service_1.findAllSessions)({
            query: {
                _id: { $nin: [...allIds, ...(archive ? archive.sessionId : [])] },
                userId: user._id,
                type: { $ne: "memorable" },
            },
            // populate: [{ path: "newsId", select: "title" }],
            page,
            limit,
        });
        for (const s of sessions) {
            if (s.newsId == null || !s.newsId) {
                continue;
            }
            let fetchNews = await axios_1.default.get(`http://localhost:5005/news/details/${s.newsId}`, {
                headers: {
                    Authorization: req.header("Authorization"),
                },
            });
            console.log(fetchNews.data);
            delete s.newsId;
            //@ts-ignore
            s.newsData = {
                _id: fetchNews.data.data._id,
                title: fetchNews.data.data.title,
            };
        }
        res.status(http_status_codes_1.StatusCodes.OK).json(sessions);
    }
    catch (error) {
        console.log("Error while fetching all sessions", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.getAllSessionsController = getAllSessionsController;
const updateSessionController = async (req, res) => {
    try {
        const user = req.authUser;
        const sessionId = req.params.sessionId;
        const checkSession = await (0, session_service_1.findSession)({
            query: { _id: sessionId, userId: user._id },
        });
        if (!checkSession) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ error: "Session not found" });
        }
        let payload = req.body;
        const session = await (0, session_service_1.updateSession)({
            query: { _id: sessionId, userId: user._id },
            update: payload,
        });
        res.status(http_status_codes_1.StatusCodes.OK).json(session);
    }
    catch (error) {
        console.log("Error while updating the session", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.updateSessionController = updateSessionController;
const deleteSessionController = async (req, res) => {
    try {
        const user = req.authUser;
        const sessionId = req.params.sessionId;
        const checkSession = await (0, session_service_1.findSession)({
            query: { _id: sessionId, userId: user._id },
        });
        if (!checkSession) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ error: "Session not found" });
        }
        await (0, message_service_1.deleteMessage)({ query: { senderId: sessionId } });
        await (0, session_service_1.deleteSession)({
            query: { _id: sessionId, userId: user._id },
        });
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ message: "Session deleted successfully." });
        let checkProject = await (0, project_service_1.findProject)({ query: { sessionIds: sessionId } });
        if (checkProject) {
            await (0, project_service_1.updateProject)({
                query: { _id: checkProject._id },
                update: { $pull: { sessionIds: sessionId } },
            });
        }
    }
    catch (error) {
        console.log("Error while deleting the session", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.deleteSessionController = deleteSessionController;
const deleteAllSessionController = async (req, res) => {
    try {
        const user = req.authUser;
        let allSession = await (0, session_service_1.findAllSessions)({
            query: { userId: user._id, type: { $ne: "memorable" } },
        });
        if (allSession.length === 0) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "Chat history is already cleared" });
        }
        for (const session of allSession) {
            await (0, message_service_1.deleteMessage)({ query: { senderId: session._id } });
            await (0, session_service_1.deleteSession)({
                query: { _id: session._id, userId: user._id },
            });
            let checkProject = await (0, project_service_1.findProject)({
                query: { sessionIds: session._id },
            });
            if (checkProject) {
                await (0, project_service_1.updateProject)({
                    query: { _id: checkProject._id },
                    update: { $pull: { sessionIds: session._id } },
                });
            }
        }
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ message: "Session deleted successfully." });
    }
    catch (error) {
        console.log("Error while deleting the session", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.deleteAllSessionController = deleteAllSessionController;
const getAllArchivedSessionsController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ error: "User not authenticated" });
        }
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 0;
        let archivedSessions = await (0, archive_service_1.findArchive)({
            query: { userId: user._id },
            populate: [
                {
                    path: "sessionId",
                    select: "title type newsId gptId isWebSearch createdAt",
                },
            ],
        });
        if (!archivedSessions) {
            return res.status(http_status_codes_1.StatusCodes.OK).json({
                data: [],
                message: "Archived sessions fetched successfully.",
            });
        }
        let paginationData = archivedSessions.sessionId.reverse();
        if (limit > 0) {
            paginationData = archivedSessions.sessionId.slice((page - 1) * limit, page * limit);
        }
        for (const s of paginationData) {
            if (s.newsId == null || !s.newsId) {
                continue;
            }
            let fetchNews = await axios_1.default.get(`http://localhost:5005/news/details/${s.newsId}`, {
                headers: {
                    Authorization: req.header("Authorization"),
                },
            });
            console.log(fetchNews.data);
            delete s.newsId;
            //@ts-ignore
            s.newsData = {
                _id: fetchNews.data.data._id,
                title: fetchNews.data.data.title,
            };
        }
        res.status(http_status_codes_1.StatusCodes.OK).json({
            data: paginationData,
            message: "Archived sessions fetched successfully.",
        });
    }
    catch (error) {
        console.log("Error while fetching archived sessions", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.getAllArchivedSessionsController = getAllArchivedSessionsController;
const addOnArchivedController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ error: "User not authenticated" });
        }
        let { sessionId } = req.params;
        let checkArchive = await (0, archive_service_1.findArchive)({ query: { userId: user._id } });
        if (checkArchive) {
            await (0, archive_service_1.updateArchive)({
                query: { userId: user._id },
                update: { $push: { sessionId: sessionId } },
            });
        }
        else {
            await (0, archive_service_1.createArchive)({ userId: user._id, sessionId: [sessionId] });
        }
        res
            .status(http_status_codes_1.StatusCodes.CREATED)
            .json({ message: "Session archived successfully." });
    }
    catch (error) {
        console.log("Error while creating session", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.addOnArchivedController = addOnArchivedController;
const removeFromArchivedController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ error: "User not authenticated" });
        }
        let { sessionId } = req.params;
        let checkArchive = await (0, archive_service_1.findArchive)({ query: { userId: user._id } });
        if (!checkArchive) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ error: "Archive not found" });
        }
        await (0, archive_service_1.updateArchive)({
            query: { userId: user._id },
            update: { $pull: { sessionId: sessionId } },
        });
        res
            .status(http_status_codes_1.StatusCodes.CREATED)
            .json({ message: "Session removed from archive successfully." });
    }
    catch (error) {
        console.log("Error while creating session", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.removeFromArchivedController = removeFromArchivedController;
const searchSessionsController = async (req, res) => {
    try {
        const user = req.authUser;
        const searchText = req.query.q;
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 0;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ error: "User not authenticated" });
        }
        function escapeRegExp(str) {
            return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // Escapes special characters
        }
        const words = searchText.split(" ");
        const archiveSessions = await (0, archive_service_1.findArchive)({ query: { userId: user._id } });
        const sessions = await (0, session_service_1.findAllSessions)({
            query: {
                ...(archiveSessions && archiveSessions.sessionId.length > 0
                    ? { _id: { $nin: archiveSessions.sessionId } }
                    : {}),
                userId: user._id,
                type: { $ne: "memorable" },
                $or: [
                    // { title: { $regex: searchText, $options: "i" } },
                    // { description: { $regex: searchText, $options: "i" } },
                    {
                        title: {
                            $in: words.map((word) => new RegExp(escapeRegExp(word), "i")),
                        },
                    },
                    {
                        description: {
                            $in: words.map((word) => new RegExp(escapeRegExp(word), "i")),
                        },
                    },
                ],
            },
            page,
            limit,
        });
        res.status(http_status_codes_1.StatusCodes.OK).json({
            data: sessions,
            message: "Sessions fetched successfully.",
        });
    }
    catch (error) {
        console.log("Error while searching sessions", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.searchSessionsController = searchSessionsController;
const searchArchivedSessionsController = async (req, res) => {
    try {
        const user = req.authUser;
        const searchText = req.query.q;
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 0;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ error: "User not authenticated" });
        }
        function escapeRegExp(str) {
            return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // Escapes special characters
        }
        const words = searchText.split(" ");
        const archiveSessions = await (0, archive_service_1.findArchive)({ query: { userId: user._id } });
        if (!archiveSessions) {
            return res.status(http_status_codes_1.StatusCodes.OK).json({
                data: [],
                message: "Sessions fetched successfully.",
            });
        }
        const sessions = await (0, session_service_1.findAllSessions)({
            query: {
                userId: user._id,
                _id: { $in: archiveSessions.sessionId },
                type: { $ne: "memorable" },
                $or: [
                    // { title: { $regex: searchText, $options: "i" } },
                    // { description: { $regex: searchText, $options: "i" } },
                    {
                        title: {
                            $in: words.map((word) => new RegExp(escapeRegExp(word), "i")),
                        },
                    },
                    {
                        description: {
                            $in: words.map((word) => new RegExp(escapeRegExp(word), "i")),
                        },
                    },
                ],
            },
            select: "title type newsId gptId isWebSearch createdAt",
            page,
            limit,
        });
        for (const s of sessions) {
            if (s.newsId == null || !s.newsId) {
                continue;
            }
            let fetchNews = await axios_1.default.get(`http://localhost:5005/news/details/${s.newsId}`, {
                headers: {
                    Authorization: req.header("Authorization"),
                },
            });
            console.log(fetchNews.data);
            delete s.newsId;
            //@ts-ignore
            s.newsData = {
                _id: fetchNews.data.data._id,
                title: fetchNews.data.data.title,
            };
        }
        res.status(http_status_codes_1.StatusCodes.OK).json({
            data: sessions,
            message: "Sessions fetched successfully.",
        });
    }
    catch (error) {
        console.log("Error while searching sessions", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: error.message });
    }
};
exports.searchArchivedSessionsController = searchArchivedSessionsController;
//# sourceMappingURL=session.controller.js.map