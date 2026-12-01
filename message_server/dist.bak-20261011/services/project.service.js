"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAllProjects = exports.deleteProject = exports.createProject = exports.updateProject = exports.distinctProjectData = exports.countProjects = exports.findAllProjects = exports.findProject = void 0;
const project_model_1 = require("../models/project.model");
const apiError_1 = require("../errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const findProject = async ({ query, populate = [], }) => {
    try {
        const project = await project_model_1.ProjectModel.findOne(query).populate(populate).lean();
        return project;
    }
    catch (error) {
        console.log("Error while finding project", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findProject = findProject;
const findAllProjects = async ({ query, populate = [], select = "", sort = { createdAt: -1 }, page = 1, limit = 0, }) => {
    try {
        const projects = await project_model_1.ProjectModel.find(query)
            .populate(populate)
            .sort(sort)
            .select(select)
            .skip((page - 1) * limit)
            .limit(limit)
            .lean();
        return projects;
    }
    catch (error) {
        console.log("Error while finding all projects", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findAllProjects = findAllProjects;
const countProjects = async ({ query, }) => {
    try {
        const count = await project_model_1.ProjectModel.countDocuments(query);
        return count;
    }
    catch (error) {
        console.log("Error while counting projects", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.countProjects = countProjects;
const distinctProjectData = async ({ query, distinct, }) => {
    try {
        const data = await project_model_1.ProjectModel.find(query).distinct(distinct);
        return data;
    }
    catch (error) {
        console.log("Error while dataing project", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.distinctProjectData = distinctProjectData;
const updateProject = async ({ query, update, }) => {
    try {
        const updatedProject = await project_model_1.ProjectModel.findOneAndUpdate(query, update, {
            returnDocument: "after", // ✅ replaces { new: true }
        });
        return updatedProject;
    }
    catch (error) {
        console.log("Error while updating project", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.updateProject = updateProject;
const createProject = async (project) => {
    try {
        const newProject = await project_model_1.ProjectModel.create(project);
        return newProject;
    }
    catch (error) {
        console.log("Error while creating project", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.createProject = createProject;
const deleteProject = async ({ query, }) => {
    try {
        const result = await project_model_1.ProjectModel.deleteOne(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting project", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteProject = deleteProject;
const deleteAllProjects = async ({ query, }) => {
    try {
        const result = await project_model_1.ProjectModel.deleteMany(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting all projects", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteAllProjects = deleteAllProjects;
//# sourceMappingURL=project.service.js.map