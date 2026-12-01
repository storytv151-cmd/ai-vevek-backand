"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.session_router = void 0;
const express_1 = __importDefault(require("express"));
const session_controller_1 = require("../controllers/user/session.controller");
const validateJWT_1 = require("../middlewares/validateJWT");
const session_router = express_1.default.Router();
exports.session_router = session_router;
session_router.post("/create", validateJWT_1.validateJWT, session_controller_1.createSessionController);
session_router.get("/all", validateJWT_1.validateJWT, session_controller_1.getAllSessionsController);
session_router.get("/search", validateJWT_1.validateJWT, session_controller_1.searchSessionsController);
session_router.patch("/update/:sessionId", validateJWT_1.validateJWT, session_controller_1.updateSessionController);
session_router.delete("/delete/all", validateJWT_1.validateJWT, session_controller_1.deleteAllSessionController);
session_router.delete("/delete/:sessionId", validateJWT_1.validateJWT, session_controller_1.deleteSessionController);
session_router.patch("/archive/add/:sessionId", validateJWT_1.validateJWT, session_controller_1.addOnArchivedController);
session_router.get("/archive/all", validateJWT_1.validateJWT, session_controller_1.getAllArchivedSessionsController);
session_router.delete("/archive/remove/:sessionId", validateJWT_1.validateJWT, session_controller_1.removeFromArchivedController);
session_router.get("/archive/search", validateJWT_1.validateJWT, session_controller_1.searchArchivedSessionsController);
//# sourceMappingURL=session.route.js.map