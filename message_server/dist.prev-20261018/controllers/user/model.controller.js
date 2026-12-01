"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllAiModelsController = void 0;
const http_status_codes_1 = require("http-status-codes");
const aiModelList_service_1 = require("../../services/aiModelList.service");
const getAllAiModelsController = async (req, res) => {
    try {
        const user = req.authUser;
        if (!user) {
            return res
                .status(http_status_codes_1.StatusCodes.UNAUTHORIZED)
                .json({ message: "User not authenticated" });
        }
        const models = await (0, aiModelList_service_1.findAllAiModels)({ query: {} });
        res
            .status(http_status_codes_1.StatusCodes.OK)
            .json({ data: models, message: "AI models fetched successfully" });
    }
    catch (error) {
        console.error("Error while fetching AI models", error);
        res
            .status(http_status_codes_1.StatusCodes.INTERNAL_SERVER_ERROR)
            .json({ message: "Something went wrong" });
    }
};
exports.getAllAiModelsController = getAllAiModelsController;
//# sourceMappingURL=model.controller.js.map