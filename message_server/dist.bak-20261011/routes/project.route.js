"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.project_router = void 0;
const express_1 = __importDefault(require("express"));
const project_controller_1 = require("../controllers/user/project.controller");
const validateJWT_1 = require("../middlewares/validateJWT");
const project_router = express_1.default.Router();
exports.project_router = project_router;
project_router.post("/create", validateJWT_1.validateJWT, project_controller_1.createProjectController);
project_router.get("/all", validateJWT_1.validateJWT, project_controller_1.getAllProjectsController);
project_router.patch("/update/:projectId", validateJWT_1.validateJWT, project_controller_1.updateProjectController);
project_router.delete("/delete/:projectId", validateJWT_1.validateJWT, project_controller_1.deleteProjectController);
project_router.patch("/add-sessions/:projectId", validateJWT_1.validateJWT, project_controller_1.addSessionsToProjectController);
project_router.patch("/remove-sessions/:projectId", validateJWT_1.validateJWT, project_controller_1.removeSessionsToProjectController);
project_router.patch("/remove-pdf/:projectId", validateJWT_1.validateJWT, project_controller_1.removePdfToProjectController);
//# sourceMappingURL=project.route.js.map