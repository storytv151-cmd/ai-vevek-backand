import express from "express";
import { notification_router } from "./notification.route";

export const rootRouter = express.Router();

rootRouter.use("/notification", notification_router);
