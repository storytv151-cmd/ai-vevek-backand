import express, { Request, Response } from "express";
import { getAllAiModelsController } from "../controllers/aiModelList.controller";

export const aiModelListRouter = express.Router();

aiModelListRouter.get("/all", async (req: Request, res: Response) => {
  console.log("Fetching all AI models");
  getAllAiModelsController(req, res);
});
