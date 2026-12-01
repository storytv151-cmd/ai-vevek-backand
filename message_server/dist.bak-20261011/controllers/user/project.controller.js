"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.removePdfToProjectController = exports.removeSessionsToProjectController = exports.addSessionsToProjectController = exports.deleteProjectController = exports.updateProjectController = exports.getAllProjectsController = exports.createProjectController = void 0;
const http_status_codes_1 = require("http-status-codes");
const project_service_1 = require("../../services/project.service");
const session_service_1 = require("../../services/session.service");
const message_service_1 = require("../../services/message.service");
const RAG_system_1 = require("../../utility/RAG.system");
const axios_1 = __importDefault(require("axios"));
const PG_service_1 = require("../../services/PG.service");
const image_service_1 = require("../../services/image.service");
const createProjectController = async (req, res) => {
    try {
        const user = req.authUser;
        // console.log(user);
        let payload = req.body;
        let checkProject = await (0, project_service_1.findProject)({
            query: { title: payload.title, userId: user._id },
        });
        if (checkProject) {
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({ message: "A project with this title already exists." });
        }
        let totalProject = await (0, project_service_1.countProjects)({ query: { userId: user._id } });
        if (totalProject >= 5) {
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({
                message: "Project limit reached. Delete one to create a new project.",
            });
        }
        const project = await (0, project_service_1.createProject)({ ...payload, userId: user._id });
        res
            .status(http_status_codes_1.StatusCodes.CREATED)
            .json({ data: project, message: "Project created successfully" });
    }
    catch (error) {
        console.log("Error while creating Project", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: error.message });
    }
};
exports.createProjectController = createProjectController;
const getAllProjectsController = async (req, res) => {
    try {
        const user = req.authUser;
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 0;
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
                let fetchNews = await axios_1.default.get(
                //@ts-ignore
                `http://localhost:5005/news/details/${s.newsId}`, {
                    headers: {
                        Authorization: req.header("Authorization"),
                    },
                });
                console.log(fetchNews.data);
                //@ts-ignore
                delete s.newsId;
                //@ts-ignore
                s.newsData = {
                    _id: fetchNews.data.data._id,
                    title: fetchNews.data.data.title,
                };
            }
        }
        projects.map((m) => {
            return { ...m, sessionIds: m.sessionIds.reverse() };
        });
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ data: projects, message: "Projects fetched successfully" });
    }
    catch (error) {
        console.log("Error while fetching all Projects", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: error.message });
    }
};
exports.getAllProjectsController = getAllProjectsController;
const updateProjectController = async (req, res) => {
    const projectId = req.params.projectId;
    let payload = req.body;
    try {
        const user = req.authUser;
        const checkProject = await (0, project_service_1.findProject)({
            query: { _id: projectId, userId: user._id },
        });
        if (!checkProject) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "Project not found" });
        }
        if (payload.pdf_url && payload.pdf_url.length <= 0) {
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({ message: "Media not found" });
        }
        const alreadyExists = checkProject.sessionIds
            .map(String)
            .includes(payload.sessionIds);
        if (alreadyExists) {
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({ message: "Session already exists in the project" });
        }
        if (payload.pdf_url &&
            checkProject.pdf_urls.length + payload.pdf_url.length > 5) {
            await (0, image_service_1.deleteAllImages)({ query: { url: { $in: payload.pdf_url } } });
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({ message: "Maximum of 5 Media allowed per project" });
        }
        const project = await (0, project_service_1.updateProject)({
            query: { _id: projectId },
            update: {
                ...(payload.title ? { title: payload.title } : {}),
                ...(payload.svg ? { svg: payload.svg } : {}),
                ...(payload.svgColour ? { svgColour: payload.svgColour } : {}),
                ...(payload.sessionIds
                    ? { $push: { sessionIds: payload.sessionIds } }
                    : {}),
                ...(payload.pdf_url ? { $push: { pdf_urls: payload.pdf_url } } : {}),
            },
        });
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ data: project, message: "Project updated successfully" });
        if (payload.sessionIds) {
            await (0, RAG_system_1.storeEmbeddingChunksAndText)({
                projectId,
                sessionId: payload.sessionIds,
            });
        }
        if (payload.pdf_url) {
            for (const e of payload.pdf_url) {
                await (0, RAG_system_1.storeEmbeddingChunksForPDF)({
                    projectId,
                    pdf_url: `${process.env.BASE_URL}/${e}`,
                });
            }
        }
        return;
    }
    catch (error) {
        console.log("Error while updating Project", error);
        await (0, project_service_1.updateProject)({
            query: { _id: projectId },
            update: {
                ...(payload.sessionIds
                    ? { $pull: { sessionIds: payload.sessionIds } }
                    : {}),
                ...(payload.pdf_url ? { $pull: { pdf_urls: payload.pdf_url } } : {}),
            },
        });
        for (const pdf_url of payload.pdf_url) {
            await (0, PG_service_1.deleteChunksByPdfUrl)({ pdfUrl: pdf_url });
        }
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: error.message });
    }
};
exports.updateProjectController = updateProjectController;
const deleteProjectController = async (req, res) => {
    try {
        const user = req.authUser;
        const projectId = req.params.projectId;
        const checkProject = await (0, project_service_1.findProject)({
            query: { _id: projectId, userId: user._id },
        });
        if (!checkProject) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "Project not found" });
        }
        await (0, message_service_1.deleteAllMessages)({
            query: { sessionId: { $in: checkProject.sessionIds } },
        });
        await (0, session_service_1.deleteAllSessions)({
            query: { _id: { $in: checkProject.sessionIds } },
        });
        await (0, project_service_1.deleteProject)({ query: { _id: projectId } });
        await (0, PG_service_1.deleteChunksByProject)({ projectId });
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ message: "Project deleted successfully" });
    }
    catch (error) {
        console.log("Error while deleting Project", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: error.message });
    }
};
exports.deleteProjectController = deleteProjectController;
const addSessionsToProjectController = async (req, res) => {
    const projectId = req.params.projectId;
    const { sessionIds } = req.body;
    try {
        const user = req.authUser;
        const project = await (0, project_service_1.findProject)({
            query: { _id: projectId, userId: user._id },
        });
        if (!project) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ mesage: "Project not found" });
        }
        if (project.sessionIds.length + 1 > 5) {
            return res.status(http_status_codes_1.StatusCodes.BAD_REQUEST).json({
                message: "You’ve reached the limit of 5 chats. Please delete an existing chat to continue",
            });
        }
        const alreadyExists = project.sessionIds.map(String).includes(sessionIds);
        if (alreadyExists) {
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({ message: "Session already exists in the project" });
        }
        await (0, project_service_1.updateProject)({
            query: { _id: projectId },
            update: { $push: { sessionIds: sessionIds } },
        });
        res.status(http_status_codes_1.StatusCodes.OK).json({ message: "Sessions added successfully" });
        await (0, RAG_system_1.storeEmbeddingChunksAndText)({ projectId, sessionId: sessionIds });
    }
    catch (error) {
        console.log("Error while adding sessions to Project", error);
        await (0, project_service_1.updateProject)({
            query: { _id: projectId },
            update: { $pull: { sessionIds: sessionIds } },
        });
        await (0, PG_service_1.deleteChunksBySessionId)({ sessionId: sessionIds });
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: error.message });
    }
};
exports.addSessionsToProjectController = addSessionsToProjectController;
const removeSessionsToProjectController = async (req, res) => {
    try {
        const user = req.authUser;
        const projectId = req.params.projectId;
        const { sessionIds } = req.body;
        const project = await (0, project_service_1.findProject)({
            query: { _id: projectId, userId: user._id },
        });
        if (!project) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "Project not found" });
        }
        await (0, project_service_1.updateProject)({
            query: { _id: projectId },
            update: { $pull: { sessionIds: sessionIds } },
        });
        await (0, PG_service_1.deleteChunksBySessionId)({ sessionId: sessionIds });
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ message: "Sessions remove successfully" });
    }
    catch (error) {
        console.log("Error while adding sessions to Project", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: error.message });
    }
};
exports.removeSessionsToProjectController = removeSessionsToProjectController;
const removePdfToProjectController = async (req, res) => {
    try {
        const user = req.authUser;
        const projectId = req.params.projectId;
        const { pdf_url } = req.body;
        const project = await (0, project_service_1.findProject)({
            query: { _id: projectId, userId: user._id },
        });
        if (!project) {
            return res
                .status(http_status_codes_1.StatusCodes.NOT_FOUND)
                .json({ message: "Project not found" });
        }
        await (0, project_service_1.updateProject)({
            query: { _id: projectId },
            update: { $pull: { pdf_urls: pdf_url } },
        });
        // await deleteAllEmbeddingChunks({ query: { pdf_url: pdf_url } });
        await (0, PG_service_1.deleteChunksByPdfUrl)({ pdfUrl: pdf_url });
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ message: "Sessions remove successfully" });
    }
    catch (error) {
        console.log("Error while adding sessions to Project", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: error.message });
    }
};
exports.removePdfToProjectController = removePdfToProjectController;
//# sourceMappingURL=project.controller.js.map