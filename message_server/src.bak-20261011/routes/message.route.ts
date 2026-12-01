import express from "express";
import {
  createMessageController,
  createMessageWithRedisController,
  getAllMessagesController,
  getMemoryMessageController,
  libraryGetController,
  likeDislikeMessageController,
  clearAllMessagesController,
  shareChatController,
  getMemorableChatsController
} from "../controllers/user/message.controller";
import { validateJWT } from "../middlewares/validateJWT";
const message_router = express.Router();

// mobile routes
// message_router.post("/create", validateJWT, createMessageController);
message_router.post("/create", validateJWT, createMessageWithRedisController);

message_router.get(
  "/get-memory-message",
  validateJWT,
  getMemoryMessageController
);

message_router.get(
  "/get-memorable-chats",
  validateJWT,
  getMemorableChatsController
);

message_router.delete(
  "/clear-messages/:sessionId",
  validateJWT,
  clearAllMessagesController
);

message_router.get("/library", validateJWT, libraryGetController);

message_router.post(
  "/like-dislike/:messageId",
  validateJWT,
  likeDislikeMessageController
);

message_router.get("/share/:sessionId/:userId", shareChatController);

message_router.get("/:sessionId", validateJWT, getAllMessagesController);

export { message_router };
