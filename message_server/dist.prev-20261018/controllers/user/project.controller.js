"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.removePdfToProjectController = exports.removeSessionsToProjectController = exports.addSessionsToProjectController = exports.deleteProjectController = exports.updateProjectController = exports.getAllProjectsController = exports.createProjectController = void 0;
const http_status_codes_1 = require("http-status-codes");
const project_service_1 = require("../../services/project.service");
const RAG_system_1 = require("../../utility/RAG.system");
const axios_1 = __importDefault(require("axios"));
const PG_service_1 = require("../../services/PG.service");
const image_service_1 = require("../../services/image.service");
const sessionCleanup_1 = require("../../utility/sessionCleanup");
const MAX_PROJECTS = 5;
const MAX_SESSIONS_PER_PROJECT = 5;
const MAX_MEDIA_PER_PROJECT = 5;
const isObjectId = (v) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
const asStringList = (v) => (Array.isArray(v) ? v : v == null || v === "" ? [] : [v]).filter((x) => typeof x === "string" && x.trim() !== "");
const pickText = (v) => typeof v === "number" ? String(v) : typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
// null, "" and [] mean "not provided" (clients send the whole form when only renaming).
const isAbsent = (v) => v == null || v === "" || (Array.isArray(v) && v.length === 0);
const createProjectController = async (req, res) => {
    try {
        const user = req.authUser;
        const title = pickText(req.body.title);
        const svg = pickText(req.body.svg);
        const svgColour = pickText(req.body.svgColour);
        if (!title || !svg || !svgColour) {
            return res.status(http_status_codes_1.StatusCodes.BAD_REQUEST).json({ message: "title, svg and svgColour are required" });
        }
        let checkProject = await (0, project_service_1.findProject)({
            query: { title, userId: user._id },
        });
        if (checkProject) {
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({ message: "A project with this title already exists." });
        }
        let totalProject = await (0, project_service_1.countProjects)({ query: { userId: user._id } });
        if (totalProject >= MAX_PROJECTS) {
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({
                message: "Project limit reached. Delete one to create a new project.",
            });
        }
        // Only the user's own chats can be attached.
        const sessionIds = (await (0, sessionCleanup_1.ownedSessionIds)(user._id, req.body.sessionIds)).slice(0, MAX_SESSIONS_PER_PROJECT);
        const pdfUrls = [...new Set(asStringList(req.body.pdf_urls ?? req.body.pdf_url))].slice(0, MAX_MEDIA_PER_PROJECT);
        const project = await (0, project_service_1.createProject)({ title, svg, svgColour, sessionIds, pdf_urls: pdfUrls, userId: user._id });
        res
            .status(http_status_codes_1.StatusCodes.CREATED)
            .json({ data: project, message: "Project created successfully" });
        // Chats and files given at creation become project knowledge too (only updates used to do this).
        const projectId = String(project._id);
        for (const sessionId of sessionIds) {
            await (0, RAG_system_1.storeEmbeddingChunksAndText)({ projectId, sessionId, userId: String(user._id) }).catch((error) => console.log("Could not add a chat to the project knowledge:", error?.message));
        }
        for (const e of pdfUrls) {
            await (0, RAG_system_1.storeEmbeddingChunksForPDF)({ projectId, pdf_url: `${process.env.BASE_URL}/${e}` }).catch((error) => console.log("Could not add a file to the project knowledge:", error?.message));
        }
    }
    catch (error) {
        console.log("Error while creating Project", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Could not create the project" });
    }
};
exports.createProjectController = createProjectController;
const getAllProjectsController = async (req, res) => {
    try {
        const user = req.authUser;
        const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
        const limit = Math.min(Math.max(0, Math.floor(Number(req.query.limit)) || 0), 100);
        const projects = await (0, project_service_1.findAllProjects)({
            query: { userId: user._id },
            populate: [
                {
                    path: "sessionIds",
                    select: "title type newsId gptId createdAt isWebSearch",
                },
            ],
            page,
            limit,
        });
        for (const p of projects) {
            for (const s of p.sessionIds) {
                //@ts-ignore
                if (s.newsId == null || !s.newsId) {
                    continue;
                }
                try {
                    let fetchNews = await axios_1.default.get(
                    //@ts-ignore
                    `http://localhost:5005/news/details/${s.newsId}`, {
                        headers: {
                            Authorization: req.header("Authorization"),
                        },
                        timeout: 10000,
                    });
                    if (fetchNews.data?.data) {
                        //@ts-ignore
                        delete s.newsId;
                        //@ts-ignore
                        s.newsData = {
                            _id: fetchNews.data.data._id,
                            title: fetchNews.data.data.title,
                        };
                    }
                }
                catch (error) {
                    //@ts-ignore
                    console.log("Could not load news", String(s.newsId), error?.message);
                }
            }
        }
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ data: projects, message: "Projects fetched successfully" });
    }
    catch (error) {
        console.log("Error while fetching all Projects", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Could not load projects" });
    }
};
exports.getAllProjectsController = getAllProjectsController;
const updateProjectController = async (req, res) => {
    const projectId = req.params.projectId;
    const user = req.authUser;
    const payload = req.body || {};
    let pdfUrls = [...new Set(asStringList(payload.pdf_url))];
    let addedSessionIds = [];
    let addedPdfUrls = [];
    try {
        if (!isObjectId(projectId)) {
            return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ message: "Project not found" });
        }
        const checkProject = await (0, project_service_1.findProject)({
            query: { _id: projectId, userId: user._id },
        });
        if (!checkProject) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "Project not found" });
        }
        if (!isAbsent(payload.pdf_url) && pdfUrls.length <= 0) {
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({ message: "Media not found" });
        }
        const title = pickText(payload.title);
        if (title && title !== checkProject.title) {
            const duplicate = await (0, project_service_1.findProject)({ query: { title, userId: user._id, _id: { $ne: checkProject._id } } });
            if (duplicate) {
                return res.status(http_status_codes_1.StatusCodes.BAD_REQUEST).json({ message: "A project with this title already exists." });
            }
        }
        if (!isAbsent(payload.sessionIds)) {
            const existing = checkProject.sessionIds.map(String);
            // The app re-sends the project's current chats (sometimes as populated objects) with every update,
            // e.g. a rename: only chats not in the project yet are additions.
            const requested = (Array.isArray(payload.sessionIds) ? payload.sessionIds : [payload.sessionIds])
                .map((s) => String(s && typeof s === "object" ? s._id : s ?? ""))
                .filter((id) => id !== "" && !existing.includes(id));
            const owned = requested.length > 0 ? await (0, sessionCleanup_1.ownedSessionIds)(user._id, requested) : [];
            if (requested.length > 0 && owned.length === 0) {
                return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ message: "Session not found" });
            }
            if (existing.length + owned.length > MAX_SESSIONS_PER_PROJECT) {
                return res.status(http_status_codes_1.StatusCodes.BAD_REQUEST).json({
                    message: "You’ve reached the limit of 5 chats. Please delete an existing chat to continue",
                });
            }
            addedSessionIds = owned;
        }
        // Files already in the project are not added (or counted, or deleted) again.
        pdfUrls = pdfUrls.filter((u) => !(checkProject.pdf_urls || []).includes(u));
        if (pdfUrls.length > 0 && (checkProject.pdf_urls?.length || 0) + pdfUrls.length > MAX_MEDIA_PER_PROJECT) {
            // The uploads can't be attached: remove the user's own image records for them.
            await (0, image_service_1.deleteAllImages)({ query: { url: { $in: pdfUrls }, user: user._id } });
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({ message: "Maximum of 5 Media allowed per project" });
        }
        addedPdfUrls = pdfUrls;
        const project = await (0, project_service_1.updateProject)({
            query: { _id: projectId, userId: user._id },
            update: {
                ...(title ? { title } : {}),
                ...(pickText(payload.svg) ? { svg: pickText(payload.svg) } : {}),
                ...(pickText(payload.svgColour) ? { svgColour: pickText(payload.svgColour) } : {}),
                ...(addedSessionIds.length || addedPdfUrls.length
                    ? {
                        $addToSet: {
                            ...(addedSessionIds.length ? { sessionIds: { $each: addedSessionIds } } : {}),
                            ...(addedPdfUrls.length ? { pdf_urls: { $each: addedPdfUrls } } : {}),
                        },
                    }
                    : {}),
            },
        });
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ data: project, message: "Project updated successfully" });
        // Knowledge is built after answering (it can take a while); on failure the additions are rolled back.
        for (const sessionId of addedSessionIds) {
            await (0, RAG_system_1.storeEmbeddingChunksAndText)({ projectId, sessionId, userId: String(user._id) });
        }
        for (const e of addedPdfUrls) {
            await (0, RAG_system_1.storeEmbeddingChunksForPDF)({
                projectId,
                pdf_url: `${process.env.BASE_URL}/${e}`,
            });
        }
    }
    catch (error) {
        console.log("Error while updating Project", error?.message);
        try {
            if (isObjectId(projectId) && (addedSessionIds.length || addedPdfUrls.length)) {
                await (0, project_service_1.updateProject)({
                    query: { _id: projectId, userId: user._id },
                    update: {
                        $pull: {
                            ...(addedSessionIds.length ? { sessionIds: { $in: addedSessionIds } } : {}),
                            ...(addedPdfUrls.length ? { pdf_urls: { $in: addedPdfUrls } } : {}),
                        },
                    },
                });
                for (const sessionId of addedSessionIds) {
                    await (0, PG_service_1.deleteChunksBySessionId)({ sessionId, projectId });
                }
                for (const pdfUrl of addedPdfUrls) {
                    await (0, PG_service_1.deleteChunksByPdfUrl)({ pdfUrl, projectId });
                }
            }
        }
        catch (rollbackError) {
            console.log("Rollback after failed project update failed:", rollbackError?.message);
        }
        if (!res.headersSent) {
            res
                .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
                .json({ message: "Could not update the project" });
        }
    }
};
exports.updateProjectController = updateProjectController;
const deleteProjectController = async (req, res) => {
    try {
        const user = req.authUser;
        const projectId = req.params.projectId;
        if (!isObjectId(projectId)) {
            return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ message: "Project not found" });
        }
        const checkProject = await (0, project_service_1.findProject)({
            query: { _id: projectId, userId: user._id },
        });
        if (!checkProject) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "Project not found" });
        }
        // Deletes the project's chats (only ones the user owns) with their messages and caches.
        await (0, sessionCleanup_1.deleteSessionsCompletely)(user._id, checkProject.sessionIds);
        await (0, project_service_1.deleteProject)({ query: { _id: projectId, userId: user._id } });
        await (0, PG_service_1.deleteChunksByProject)({ projectId });
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ message: "Project deleted successfully" });
    }
    catch (error) {
        console.log("Error while deleting Project", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Could not delete the project" });
    }
};
exports.deleteProjectController = deleteProjectController;
const addSessionsToProjectController = async (req, res) => {
    const projectId = req.params.projectId;
    const user = req.authUser;
    let added = [];
    try {
        if (!isObjectId(projectId)) {
            return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ message: "Project not found" });
        }
        const project = await (0, project_service_1.findProject)({
            query: { _id: projectId, userId: user._id },
        });
        if (!project) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "Project not found" });
        }
        const owned = await (0, sessionCleanup_1.ownedSessionIds)(user._id, req.body.sessionIds);
        if (owned.length === 0) {
            return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ message: "Session not found" });
        }
        const existing = project.sessionIds.map(String);
        if (owned.some((id) => existing.includes(id))) {
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({ message: "Session already exists in the project" });
        }
        if (existing.length + owned.length > MAX_SESSIONS_PER_PROJECT) {
            return res.status(http_status_codes_1.StatusCodes.BAD_REQUEST).json({
                message: "You’ve reached the limit of 5 chats. Please delete an existing chat to continue",
            });
        }
        await (0, project_service_1.updateProject)({
            query: { _id: projectId, userId: user._id },
            update: { $addToSet: { sessionIds: { $each: owned } } },
        });
        added = owned;
        res.status(http_status_codes_1.StatusCodes.OK).json({ message: "Sessions added successfully" });
        for (const sessionId of owned) {
            await (0, RAG_system_1.storeEmbeddingChunksAndText)({ projectId, sessionId, userId: String(user._id) });
        }
    }
    catch (error) {
        console.log("Error while adding sessions to Project", error?.message);
        try {
            if (added.length) {
                await (0, project_service_1.updateProject)({
                    query: { _id: projectId, userId: user._id },
                    update: { $pull: { sessionIds: { $in: added } } },
                });
                for (const sessionId of added) {
                    await (0, PG_service_1.deleteChunksBySessionId)({ sessionId, projectId });
                }
            }
        }
        catch (rollbackError) {
            console.log("Rollback after failed add-sessions failed:", rollbackError?.message);
        }
        if (!res.headersSent) {
            res
                .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
                .json({ message: "Could not add the chat to the project" });
        }
    }
};
exports.addSessionsToProjectController = addSessionsToProjectController;
const removeSessionsToProjectController = async (req, res) => {
    try {
        const user = req.authUser;
        const projectId = req.params.projectId;
        if (!isObjectId(projectId)) {
            return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ message: "Project not found" });
        }
        const sessionIds = asStringList(req.body.sessionIds).filter(isObjectId);
        const project = await (0, project_service_1.findProject)({
            query: { _id: projectId, userId: user._id },
        });
        if (!project) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "Project not found" });
        }
        // Only sessions that are actually in this project.
        const inProject = sessionIds.filter((id) => project.sessionIds.map(String).includes(id));
        if (inProject.length) {
            await (0, project_service_1.updateProject)({
                query: { _id: projectId, userId: user._id },
                update: { $pull: { sessionIds: { $in: inProject } } },
            });
            for (const sessionId of inProject) {
                await (0, PG_service_1.deleteChunksBySessionId)({ sessionId, projectId });
            }
        }
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ message: "Sessions remove successfully" });
    }
    catch (error) {
        console.log("Error while removing sessions from Project", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Could not remove the chat from the project" });
    }
};
exports.removeSessionsToProjectController = removeSessionsToProjectController;
const removePdfToProjectController = async (req, res) => {
    try {
        const user = req.authUser;
        const projectId = req.params.projectId;
        const pdfUrls = asStringList(req.body.pdf_url);
        if (!isObjectId(projectId)) {
            return res.status(http_status_codes_1.StatusCodes.NOT_FOUND).json({ message: "Project not found" });
        }
        const project = await (0, project_service_1.findProject)({
            query: { _id: projectId, userId: user._id },
        });
        if (!project) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "Project not found" });
        }
        // Only media that belong to this project.
        const inProject = pdfUrls.filter((u) => (project.pdf_urls || []).includes(u));
        if (inProject.length) {
            await (0, project_service_1.updateProject)({
                query: { _id: projectId, userId: user._id },
                update: { $pull: { pdf_urls: { $in: inProject } } },
            });
            for (const pdfUrl of inProject) {
                await (0, PG_service_1.deleteChunksByPdfUrl)({ pdfUrl, projectId });
            }
        }
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ message: "Sessions remove successfully" });
    }
    catch (error) {
        console.log("Error while removing media from Project", error?.message);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Could not remove the media" });
    }
};
exports.removePdfToProjectController = removePdfToProjectController;
//# sourceMappingURL=project.controller.js.map