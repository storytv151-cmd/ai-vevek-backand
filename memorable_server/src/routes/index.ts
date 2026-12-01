import express from "express";
import { memorable_router } from "./memorable.route";

export const rootRouter = express.Router();

rootRouter.use("/memorable", memorable_router);
