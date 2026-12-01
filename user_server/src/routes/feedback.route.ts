import express from "express";
import { validateJWT } from "../middlewares/validateJWT";
import {
  createFeedbackController,
  getFeedbackController,
} from "../controllers/user/feedback.controller";

const feedback_Router = express.Router();

feedback_Router.post("/", validateJWT, createFeedbackController);
feedback_Router.get("/", validateJWT, getFeedbackController);

export { feedback_Router };
