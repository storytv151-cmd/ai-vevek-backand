import express from "express";
import { session_router } from "./session.route";
import { message_router } from "./message.route";
import { GPTs_router } from "./GPTs.route";
import { project_router } from "./project.route";
import { ai_model_list_router } from "./aiModelList.route";
import { template_router } from "./template.route";
import { generation_router } from "./generation.route";

export const rootRouter = express.Router();

rootRouter.use("/session", session_router);
rootRouter.use("/message", message_router);
rootRouter.use("/project", project_router);
rootRouter.use("/gpts", GPTs_router);
rootRouter.use("/models", ai_model_list_router);
rootRouter.use("/templates", template_router);
rootRouter.use("/v1/generations", generation_router);
