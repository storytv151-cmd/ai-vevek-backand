import express from "express";
import {
  createTemplateController,
  getTemplatesController,
} from "../controllers/template.controller";
import { validateJWT } from "../middlewares/validateJWT";

const template_router = express.Router();

template_router.post("/", validateJWT, createTemplateController);
// Templates are public content, so listing them needs no login.
template_router.get("/", getTemplatesController);

export { template_router };
