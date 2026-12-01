import express, { Request, Response } from "express";
import {
  getAllNewsController,
  getOneNewsController,
  getHeaderDataOfNewsController,
  doSavedandUnsavedNewsController,
  getAllSavedNewsController,
  dislikeNewsController,
  saveCategoryNewsController,
  getKeepReadingNewsController,
} from "../controllers/news.controller";

export const newsRouter = express.Router();

newsRouter.get("/all", async (req: Request, res: Response) => {
  console.log("Fetching all news");
  getAllNewsController(req, res);
});

newsRouter.get("/keep-reading/:newsId", async (req: Request, res: Response) => {
  console.log("Fetching keep reading news");
  getKeepReadingNewsController(req, res);
});

newsRouter.get("/details/:id", async (req: Request, res: Response) => {
  console.log(`news with ID: ${req.params.sessionId}`);
  getOneNewsController(req, res);
});

newsRouter.get("/header-data", async (req: Request, res: Response) => {
  console.log("Fetching header data of news");
  getHeaderDataOfNewsController(req, res);
});

newsRouter.post("/saved-category", async (req: Request, res: Response) => {
  console.log(`Category saved : ${req.body}`);
  saveCategoryNewsController(req, res);
});

newsRouter.post("/saved-news/:id", async (req: Request, res: Response) => {
  console.log(`Toggling saved status for news ID: ${req.params.id}`);
  doSavedandUnsavedNewsController(req, res);
});

newsRouter.get("/saved-news", async (req: Request, res: Response) => {
  console.log("Fetching all saved news");
  getAllSavedNewsController(req, res);
});

newsRouter.patch("/dislike/:id", async (req: Request, res: Response) => {
  console.log(`news with ID: ${req.params.sessionId}`);
  dislikeNewsController(req, res);
});
