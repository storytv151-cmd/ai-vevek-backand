"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchArchivedSessionsController = exports.searchSessionsController = exports.removeFromArchivedController = exports.addOnArchivedController = exports.getAllArchivedSessionsController = exports.deleteAllSessionController = exports.deleteSessionController = exports.updateSessionController = exports.getAllSessionsController = exports.createSessionController = void 0;
const http_status_codes_1 = require("http-status-codes");
const session_service_1 = require("../../services/session.service");
const project_service_1 = require("../../services/project.service");
const archive_service_1 = require("../../services/archive.service");
const archive_model_1 = require("../../models/archive.model");
const sessionCleanup_1 = require("../../utility/sessionCleanup");
const axios_1 = __importDefault(require("axios"));
const startServer_1 = require("../../utility/startServer");
const isObjectId = (v) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
// page >= 1; limit 0 means "all" (as before) but an explicit limit is capped.
const readPaging = (req) => ({
    page: Math.max(1, Math.floor(Number(req.query.page)) || 1),
    limit: Math.min(Math.max(0, Math.floor(Number(req.query.limit)) || 0), 200),
});
// true/false, also when sent as "true"/"false"; anything else is ignored.
const asBool = (v) => (v === true || v === "true" ? true : v === false || v === "false" ? false : undefined);
// Fields a client may set on its own session (everything else is server-managed).
const sessionFields = (body, { forCreate }) => {
    const out = {};
    if (typeof body?.title === "string")
        out.title = body.title.slice(0, 300);
    if (typeof body?.type === "string" && body.type !== "memorable")
        out.type = body.type;
    if (isObjectId(String(body?.newsId ?? "")))
        out.newsId = body.newsId;
    if (isObjectId(String(body?.gptId ?? "")))
        out.gptId = body.gptId;
    const isWebSearch = asBool(body?.isWebSearch);
    if (isWebSearch !== undefined)
        out.isWebSearch = isWebSearch;
    const isTempChat = asBool(body?.isTempChat);
    if (forCreate && isTempChat !== undefined)
        out.isTempChat = isTempChat;
    // A temporary chat can be kept (turned into a normal one), not the other way round.
    if (!forCreate && isTempChat === false)
        out.isTempChat = false;
    return out;
};
// Adds {newsData: {_id, title}} for sessions linked to a news article; a missing article is skipped.
const attachNewsData = async (sessions, authorization) => {
    for (const s of sessions) {
        if (s?.newsId == null || !s.newsId)
            continue;
        try {
            const fetchNews = await axios_1.default.get(`http://localhost:5005/news/details/${s.newsId}`, {
                headers: { Authorization: authorization },
                timeout: 10000,
            });
            if (fetchNews.data?.data) {
                delete s.newsId;
                s.newsData = {
                    _id: fetchNews.data.data._id,
                    title: fetchNews.data.data.title,
                };
            }
        }
        catch (error) {
            console.log("Could not load news", String(s.newsId), error?.message);
        }
    }
};
const searchWords = (q) => (typeof q === "string" ? q : "")
    .split(/\s+/)
    .map((w) => w.trim().slice(0, 50))
    .filter(Boolean)
    .slice(0, 10);
function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); // Escapes special characters
}
const createSessionController = async (req, res) => {
    try {
        const user = req.authUser;
        const session = await (0, session_service_1.createSession)({ ...sessionFields(req.body, { forCreate: true }), userId: user._id });
        res.status(http_status_codes_1.StatusCodes.CREATED).json(session);
    }
    catch (error) {
        console.log("Error while creating session", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: "Could not create the session" });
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
        const { page, limit } = readPaging(req);
        let archive = await (0, archive_service_1.findArchive)({ query: { userId: user._id } });
        const sessions = await (0, session_service_1.findAllSessions)({
            query: {
                _id: { $nin: [...allIds, ...(archive ? archive.sessionId : [])] },
                userId: user._id,
                type: { $ne: "memorable" },
                isTempChat: { $ne: true },
            },
            // populate: [{ path: "newsId", select: "title" }],
            page,
            limit,
        });
        await attachNewsData(sessions, req.header("Authorization"));
        res.status(http_status_codes_1.StatusCodes.OK).json(sessions);
    }
    catch (error) {
        console.log("Error while fetching all sessions", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: "Could not load sessions" });
    }
};
exports.getAllSessionsController = getAllSessionsController;
const updateSessionController = async (req, res) => {
    try {
        const user = req.authUser;
        const sessionId = req.params.sessionId;
        if (!isObjectId(sessionId)) {
            return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ error: "Session not found" });
        }
        // The memory session (reminders, todos) is found by its type and title: it can't be edited as a chat.
        const checkSession = await (0, session_service_1.findSession)({
            query: { _id: sessionId, userId: user._id, type: { $ne: "memorable" } },
        });
        if (!checkSession) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ error: "Session not found" });
        }
        // Only client-editable fields; userId, lastResId, etc. can't be changed through this endpoint.
        const fields = sessionFields(req.body, { forCreate: false });
        const session = await (0, session_service_1.updateSession)({
            query: { _id: sessionId, userId: user._id },
            update: { $set: fields },
        });
        // Keeping a temporary chat: move its cached messages to the normal cache so they get saved.
        if (checkSession.isTempChat && fields.isTempChat === false) {
            const tempKey = `tempchat:${sessionId}:${user._id.toString()}`;
            const chatKey = `chat:${sessionId}:${user._id.toString()}`;
            if (await startServer_1.redisClient.exists(tempKey)) {
                await startServer_1.redisClient.renameNX(tempKey, chatKey).catch(() => undefined);
                await startServer_1.redisClient.del(`shadow_${tempKey}`);
                await startServer_1.redisClient.set(`shadow_${chatKey}`, "1", { EX: 3600 });
            }
        }
        res.status(http_status_codes_1.StatusCodes.OK).json(session);
    }
    catch (error) {
        console.log("Error while updating the session", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: "Could not update the session" });
    }
};
exports.updateSessionController = updateSessionController;
const deleteSessionController = async (req, res) => {
    try {
        const user = req.authUser;
        const sessionId = req.params.sessionId;
        const checkSession = isObjectId(sessionId)
            ? await (0, session_service_1.findSession)({ query: { _id: sessionId, userId: user._id } })
            : null;
        if (!checkSession) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ error: "Session not found" });
        }
        // Messages, cached chat, project links, archive entry and project chunks go with it.
        await (0, sessionCleanup_1.deleteSessionsCompletely)(user._id, [sessionId]);
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ message: "Session deleted successfully." });
    }
    catch (error) {
        console.log("Error while deleting the session", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: "Could not delete the session" });
    }
};
exports.deleteSessionController = deleteSessionController;
const deleteAllSessionController = async (req, res) => {
    try {
        const user = req.authUser;
        let allSession = await (0, session_service_1.findAllSessions)({
            query: { userId: user._id, type: { $ne: "memorable" } },
            select: "_id",
        });
        if (allSession.length === 0) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "Chat history is already cleared" });
        }
        await (0, sessionCleanup_1.deleteSessionsCompletely)(user._id, allSession.map((s) => s._id));
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ message: "Session deleted successfully." });
    }
    catch (error) {
        console.log("Error while deleting the session", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: "Could not delete the sessions" });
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
        const { page, limit } = readPaging(req);
        let archivedSessions = await (0, archive_service_1.findArchive)({
            query: { userId: user._id },
            populate: [
                {
                    path: "sessionId",
                    select: "title type newsId gptId isWebSearch createdAt userId",
                },
            ],
        });
        if (!archivedSessions) {
            return res.status(http_status_codes_1.StatusCodes.OK).json({
                data: [],
                message: "Archived sessions fetched successfully.",
            });
        }
        // Newest first; entries for deleted or someone else's sessions are left out.
        let paginationData = [...archivedSessions.sessionId]
            .reverse()
            .filter((s) => s && String(s.userId) === String(user._id));
        if (limit > 0) {
            paginationData = paginationData.slice((page - 1) * limit, page * limit);
        }
        paginationData = paginationData.map((s) => {
            const { userId, ...rest } = s;
            return rest;
        });
        await attachNewsData(paginationData, req.header("Authorization"));
        res.status(http_status_codes_1.StatusCodes.OK).json({
            data: paginationData,
            message: "Archived sessions fetched successfully.",
        });
    }
    catch (error) {
        console.log("Error while fetching archived sessions", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: "Could not load archived sessions" });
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
        const session = isObjectId(sessionId)
            ? await (0, session_service_1.findSession)({ query: { _id: sessionId, userId: user._id } })
            : null;
        if (!session) {
            return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ error: "Session not found" });
        }
        // One archive document per user, no duplicate entries (atomic, so parallel requests can't race).
        await archive_model_1.ArchiveModel.updateOne({ userId: user._id }, { $addToSet: { sessionId: session._id } }, { upsert: true });
        res
            .status(http_status_codes_1.StatusCodes.CREATED)
            .json({ message: "Session archived successfully." });
    }
    catch (error) {
        console.log("Error while archiving session", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: "Could not archive the session" });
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
        if (!isObjectId(sessionId)) {
            return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ error: "Session not found" });
        }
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
        console.log("Error while removing session from archive", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: "Could not update the archive" });
    }
};
exports.removeFromArchivedController = removeFromArchivedController;
const searchSessionsController = async (req, res) => {
    try {
        const user = req.authUser;
        const { page, limit } = readPaging(req);
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ error: "User not authenticated" });
        }
        const words = searchWords(req.query.q);
        if (words.length === 0) {
            return res.status(http_status_codes_1.StatusCodes.OK).json({ data: [], message: "Sessions fetched successfully." });
        }
        const patterns = words.map((word) => new RegExp(escapeRegExp(word), "i"));
        const archiveSessions = await (0, archive_service_1.findArchive)({ query: { userId: user._id } });
        const sessions = await (0, session_service_1.findAllSessions)({
            query: {
                ...(archiveSessions && archiveSessions.sessionId.length > 0
                    ? { _id: { $nin: archiveSessions.sessionId } }
                    : {}),
                userId: user._id,
                type: { $ne: "memorable" },
                isTempChat: { $ne: true },
                $or: [{ title: { $in: patterns } }, { description: { $in: patterns } }],
            },
            page,
            limit: limit || 100,
        });
        res.status(http_status_codes_1.StatusCodes.OK).json({
            data: sessions,
            message: "Sessions fetched successfully.",
        });
    }
    catch (error) {
        console.log("Error while searching sessions", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: "Could not search sessions" });
    }
};
exports.searchSessionsController = searchSessionsController;
const searchArchivedSessionsController = async (req, res) => {
    try {
        const user = req.authUser;
        const { page, limit } = readPaging(req);
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ error: "User not authenticated" });
        }
        const words = searchWords(req.query.q);
        const archiveSessions = await (0, archive_service_1.findArchive)({ query: { userId: user._id } });
        if (!archiveSessions || words.length === 0) {
            return res.status(http_status_codes_1.StatusCodes.OK).json({
                data: [],
                message: "Sessions fetched successfully.",
            });
        }
        const patterns = words.map((word) => new RegExp(escapeRegExp(word), "i"));
        const sessions = await (0, session_service_1.findAllSessions)({
            query: {
                userId: user._id,
                _id: { $in: archiveSessions.sessionId },
                type: { $ne: "memorable" },
                $or: [{ title: { $in: patterns } }, { description: { $in: patterns } }],
            },
            select: "title type newsId gptId isWebSearch createdAt",
            page,
            limit: limit || 100,
        });
        await attachNewsData(sessions, req.header("Authorization"));
        res.status(http_status_codes_1.StatusCodes.OK).json({
            data: sessions,
            message: "Sessions fetched successfully.",
        });
    }
    catch (error) {
        console.log("Error while searching sessions", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ error: "Could not search sessions" });
    }
};
exports.searchArchivedSessionsController = searchArchivedSessionsController;
//# sourceMappingURL=session.controller.js.map