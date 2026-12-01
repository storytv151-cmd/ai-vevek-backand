"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.template_router = void 0;
const express_1 = __importDefault(require("express"));
const template_controller_1 = require("../controllers/user/template.controller");
const validateJWT_1 = require("../middlewares/validateJWT");
const validateAdmin_1 = require("../middlewares/validateAdmin");
const template_router = express_1.default.Router();
exports.template_router = template_router;
// Templates are shown to every user, so only admins can add them.
template_router.post("/", validateJWT_1.validateJWT, validateAdmin_1.validateAdmin, template_controller_1.createTemplateController);
template_router.get("/", validateJWT_1.validateJWT, template_controller_1.getTemplatesController);
//# sourceMappingURL=template.route.js.map