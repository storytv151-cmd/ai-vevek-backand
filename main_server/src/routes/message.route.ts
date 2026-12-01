import express, { Request, Response } from "express";
import {
  createMessageController,
  createMessageWithRedisController,
  getAllMessagesController,
  getAllLibraryController,
  doLikeDislikeOnMessagesController,
  removeAllMessagesController,
  shareAllMessagesController,
  getAllMemorableChatsController
} from "../controllers/message.controller";

export const messageRouter = express.Router();

messageRouter.post("/", async (req: Request, res: Response) => {
  console.log("Creating message:", req.body);
  createMessageController(req, res);
});

messageRouter.post("/create", async (req: Request, res: Response) => {
  console.log("Creating message with Redis:", req.body);
  createMessageWithRedisController(req, res);
});

messageRouter.delete(
  "/clear-messages/:sessionId",
  async (req: Request, res: Response) => {
    console.log("Removing all messages for session:", req.params.sessionId);
    removeAllMessagesController(req, res);
  }
);

messageRouter.get("/all/:sessionId", async (req: Request, res: Response) => {
  console.log("Fetching all messages for session:", req.params.sessionId);
  getAllMessagesController(req, res);
});

messageRouter.get("/memorable-chats", async (req: Request, res: Response) => {
  console.log("Fetching all memorable chats");
  getAllMemorableChatsController(req, res);
});

messageRouter.get(
  "/share/:sessionId/:userId",
  async (req: Request, res: Response) => {
    console.log("Fetching all messages for session:", req.params.sessionId);
    shareAllMessagesController(req, res);
  }
);

messageRouter.get("/library", async (req: Request, res: Response) => {
  console.log("Fetching library data");
  getAllLibraryController(req, res);
});

messageRouter.post(
  "/like-dislike/:messageId",
  async (req: Request, res: Response) => {
    console.log(
      "Liking/Disliking message:",
      req.params.messageId,
      "with data:",
      req.body
    );
    doLikeDislikeOnMessagesController(req, res);
  }
);
