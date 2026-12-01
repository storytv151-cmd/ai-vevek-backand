import express from "express";
import { validateJWT } from "../middlewares/validateJWT";
import {
  getAllNewsController,
  getByIDNewsController,
  headerNewsController,
  getByIdNewsForInternalController,
  getSavedNewsController,
  saveNewsController,
  newsDislikeNewsController,
  saveFilterController,
  keepReadingController,
} from "../controllers/news.controller";

export const news_router = express.Router();

news_router.get("/internal/details/:id", getByIdNewsForInternalController);

news_router.use(validateJWT);
news_router.get("/all", getAllNewsController);
news_router.get("/header-data", headerNewsController);
news_router.get("/details/:id", getByIDNewsController);
news_router.patch("/dislike/:id", newsDislikeNewsController);
news_router.post("/save-category", saveFilterController);
news_router.post("/save-news/:id", saveNewsController);
news_router.get("/saved-news", getSavedNewsController);
news_router.get("/keep-reading/:newsId", keepReadingController);
