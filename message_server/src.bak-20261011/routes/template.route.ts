import express from "express";
import {
  createTemplateController,
  getTemplatesController,
} from "../controllers/user/template.controller";
import { validateJWT } from "../middlewares/validateJWT";

const template_router = express.Router();

template_router.post("/", validateJWT, createTemplateController);
template_router.get("/", validateJWT, getTemplatesController);

export { template_router };
