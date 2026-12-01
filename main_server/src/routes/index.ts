import express, { Request, Response, NextFunction } from "express";
import { userRouter } from "./user.route";
import { messageRouter } from "./message.route";
import { sessionRouter } from "./session.route";
import { memorableRouter } from "./memorable.route";
import { projectRouter } from "./project.route";
import { uploadRouter } from "./upload.route";
import { newsRouter } from "./news.route";
import { GPTsRouter } from "./GPTs.route";
import { aiModelListRouter } from "./aiModelList.route";
import { subscriptionRoute } from "./subscription.route";
import { feedbackRouter } from "./feedback.route";
import { template_router } from "./template.route";

export const rootRouter = express.Router();

rootRouter.use(
  "/:type",
  async (req: Request, res: Response, next: NextFunction) => {
    const { type } = req.params;
    if (type === "user") {
      console.log("User route accessed");

      return userRouter(req, res, next);
    } else if (type === "message") {
      console.log("Message route accessed");

      return messageRouter(req, res, next);
    } else if (type === "session") {
      console.log("Session route accessed");

      return sessionRouter(req, res, next);
    } else if (type === "memorable") {
      console.log("Memorable route accessed");

      return memorableRouter(req, res, next);
    } else if (type === "project") {
      console.log("Project route accessed");

      return projectRouter(req, res, next);
    } else if (type === "GPTs") {
      console.log("GPTs route accessed");

      return GPTsRouter(req, res, next);
    } else if (type === "upload") {
      console.log("Upload route accessed");

      return uploadRouter(req, res, next);
    } else if (type === "news") {
      console.log("news route accessed");

      return newsRouter(req, res, next);
    } else if (type === "models") {
      console.log("AI Models route accessed");

      return aiModelListRouter(req, res, next);
    } else if (type === "subscription") {
      console.log("Subscription route accessed");

      return subscriptionRoute(req, res, next);
    } else if (type === "feedback") {
      console.log("Feedback route accessed");
      return feedbackRouter(req, res, next);
    } else if (type === "templates") {
      console.log("Templates route accessed");
      return template_router(req, res, next);
    }

    return res.status(404).json({ error: "Unknown route" });
  }
);
