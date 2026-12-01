"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.rootRouter = void 0;
const express_1 = __importDefault(require("express"));
const session_route_1 = require("./session.route");
const message_route_1 = require("./message.route");
const GPTs_route_1 = require("./GPTs.route");
const project_route_1 = require("./project.route");
const aiModelList_route_1 = require("./aiModelList.route");
const template_route_1 = require("./template.route");
exports.rootRouter = express_1.default.Router();
exports.rootRouter.use("/session", session_route_1.session_router);
exports.rootRouter.use("/message", message_route_1.message_router);
exports.rootRouter.use("/project", project_route_1.project_router);
exports.rootRouter.use("/gpts", GPTs_route_1.GPTs_router);
exports.rootRouter.use("/models", aiModelList_route_1.ai_model_list_router);
exports.rootRouter.use("/templates", template_route_1.template_router);
//# sourceMappingURL=index.js.map