import express from "express";
import { news_router } from "./news.route";


export const rootRouter = express.Router();

rootRouter.use("/news", news_router);

