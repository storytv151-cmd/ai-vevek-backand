import express, { Request, Response } from "express";
import {
  getFeedbacksController,
  createFeedbackController,
} from "../controllers/feedback.controller";

export const feedbackRouter = express.Router();

feedbackRouter.get("/", async (req: Request, res: Response) => {
  console.log("Fetching all feedbacks");
  getFeedbacksController(req, res);
});

feedbackRouter.post("/", async (req: Request, res: Response) => {
  console.log("Creating new feedback");
  createFeedbackController(req, res);
});
