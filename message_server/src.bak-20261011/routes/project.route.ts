import express from "express";
import {
  createProjectController,
  getAllProjectsController,
  deleteProjectController,
  updateProjectController,
  addSessionsToProjectController,
  removeSessionsToProjectController,
  removePdfToProjectController,
} from "../controllers/user/project.controller";
import { validateJWT } from "../middlewares/validateJWT";
const project_router = express.Router();

project_router.post("/create", validateJWT, createProjectController);
project_router.get("/all", validateJWT, getAllProjectsController);
project_router.patch(
  "/update/:projectId",
  validateJWT,
  updateProjectController
);
project_router.delete(
  "/delete/:projectId",
  validateJWT,
  deleteProjectController
);
project_router.patch(
  "/add-sessions/:projectId",
  validateJWT,
  addSessionsToProjectController
);
project_router.patch(
  "/remove-sessions/:projectId",
  validateJWT,
  removeSessionsToProjectController
);
project_router.patch(
  "/remove-pdf/:projectId",
  validateJWT,
  removePdfToProjectController
);

export { project_router };
