"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ai_model_list_router = void 0;
const express_1 = __importDefault(require("express"));
const model_controller_1 = require("../controllers/user/model.controller");
const validateJWT_1 = require("../middlewares/validateJWT");
const ai_model_list_router = express_1.default.Router();
exports.ai_model_list_router = ai_model_list_router;
ai_model_list_router.get("/all", validateJWT_1.validateJWT, model_controller_1.getAllAiModelsController);
//# sourceMappingURL=aiModelList.route.js.map