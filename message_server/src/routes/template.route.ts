import express from "express";
import {
  createTemplateController,
  getTemplatesController,
} from "../controllers/user/template.controller";
import { validateJWT } from "../middlewares/validateJWT";
import { validateAdmin } from "../middlewares/validateAdmin";

const template_router = express.Router();

// Templates are shown to every user, so only admins can add them.
template_router.post("/", validateJWT, validateAdmin, createTemplateController);
template_router.get("/", validateJWT, getTemplatesController);

export { template_router };
