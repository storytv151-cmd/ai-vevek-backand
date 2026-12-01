"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.message_router = void 0;
const express_1 = __importDefault(require("express"));
const message_controller_1 = require("../controllers/user/message.controller");
const validateJWT_1 = require("../middlewares/validateJWT");
const message_router = express_1.default.Router();
exports.message_router = message_router;
// mobile routes
// message_router.post("/create", validateJWT, createMessageController);
message_router.post("/create", validateJWT_1.validateJWT, message_controller_1.createMessageWithRedisController);
message_router.get("/get-memory-message", validateJWT_1.validateJWT, message_controller_1.getMemoryMessageController);
message_router.get("/get-memorable-chats", validateJWT_1.validateJWT, message_controller_1.getMemorableChatsController);
message_router.delete("/clear-messages/:sessionId", validateJWT_1.validateJWT, message_controller_1.clearAllMessagesController);
message_router.get("/library", validateJWT_1.validateJWT, message_controller_1.libraryGetController);
message_router.post("/like-dislike/:messageId", validateJWT_1.validateJWT, message_controller_1.likeDislikeMessageController);
message_router.get("/share/:sessionId/:userId", message_controller_1.shareChatController);
message_router.get("/:sessionId", validateJWT_1.validateJWT, message_controller_1.getAllMessagesController);
//# sourceMappingURL=message.route.js.map