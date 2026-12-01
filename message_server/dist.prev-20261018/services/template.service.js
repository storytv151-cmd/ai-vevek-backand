"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteTemplate = exports.createTemplateData = exports.countTemplates = exports.findAllTemplates = exports.findTemplate = void 0;
const template_model_1 = require("../models/template.model");
const apiError_1 = require("../errors/apiError");
const http_status_codes_1 = require("http-status-codes");
const findTemplate = async ({ query, }) => {
    try {
        const template = await template_model_1.Template.findOne(query).lean();
        return template;
    }
    catch (error) {
        console.log("Error while finding template", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findTemplate = findTemplate;
const findAllTemplates = async ({ query, sort = { createdAt: -1 }, page = 1, limit = 10, }) => {
    try {
        const skip = (Number(page) - 1) * Number(limit);
        const findQuery = template_model_1.Template.find(query).sort(sort).skip(skip);
        if (Number(limit) > 0) {
            findQuery.limit(Number(limit));
        }
        const templates = await findQuery.lean();
        return templates;
    }
    catch (error) {
        console.log("Error while finding all templates", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.findAllTemplates = findAllTemplates;
const countTemplates = async ({ query, }) => {
    try {
        const count = await template_model_1.Template.countDocuments(query);
        return count;
    }
    catch (error) {
        console.log("Error while counting templates", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.countTemplates = countTemplates;
const createTemplateData = async (data) => {
    try {
        const newTemplate = await template_model_1.Template.create(data);
        return newTemplate;
    }
    catch (error) {
        console.log("Error while creating template", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.createTemplateData = createTemplateData;
const deleteTemplate = async ({ query, }) => {
    try {
        const result = await template_model_1.Template.deleteOne(query);
        return result;
    }
    catch (error) {
        console.log("Error while deleting template", error);
        throw new apiError_1.APIError(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR, error.message);
    }
};
exports.deleteTemplate = deleteTemplate;
//# sourceMappingURL=template.service.js.map