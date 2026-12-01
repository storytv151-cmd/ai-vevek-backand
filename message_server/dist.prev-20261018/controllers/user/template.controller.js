"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTemplatesController = exports.createTemplateController = void 0;
const http_status_codes_1 = require("http-status-codes");
const template_service_1 = require("../../services/template.service");
const createTemplateController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ message: "User not authenticated" });
        }
        const { title, prompt, url, type } = req.body;
        if (!title || !prompt || !url || !type) {
            return res
                .status(http_status_codes_1.StatusCodes.BAD_REQUEST)
                .json({ message: "All fields are required (title, prompt, url, type)" });
        }
        const template = await (0, template_service_1.createTemplateData)({ title, prompt, url, type });
        res
            .status(http_status_codes_1.StatusCodes.CREATED)
            .json({ data: template, message: "Template created successfully" });
    }
    catch (error) {
        console.error("Error while creating template", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Something went wrong" });
    }
};
exports.createTemplateController = createTemplateController;
const getTemplatesController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ message: "User not authenticated" });
        }
        const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
        const limit = Math.min(Math.max(1, Math.floor(Number(req.query.limit)) || 10), 100);
        const type = req.query.type;
        const query = {};
        if (type && type !== "all") {
            query.type = type;
        }
        const templates = await (0, template_service_1.findAllTemplates)({ query, page, limit });
        const totalCount = await (0, template_service_1.countTemplates)({ query });
        res.status(http_status_codes_1.StatusCodes.OK).json({
            data: {
                templates,
                totalCount,
                currentPage: page,
                totalPages: limit > 0 ? Math.ceil(totalCount / limit) : 1,
            },
            message: "Templates fetched successfully",
        });
    }
    catch (error) {
        console.error("Error while fetching templates", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Something went wrong" });
    }
};
exports.getTemplatesController = getTemplatesController;
//# sourceMappingURL=template.controller.js.map