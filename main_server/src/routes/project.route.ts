import express, { Request, Response } from "express";
import {
  addSessionsToProjectController,
  createProjectController,
  deleteProjectController,
  getAllProjectsController,
  updateProjectController,
  removeSessionsToProjectController,
  removePdfToProjectController,
} from "../controllers/project.controller";

export const projectRouter = express.Router();

projectRouter.post("/create", async (req: Request, res: Response) => {
  console.log("Creating project:", req.body);
  createProjectController(req, res);
});

projectRouter.get("/all", async (req: Request, res: Response) => {
  console.log("Fetching all projects");
  getAllProjectsController(req, res);
});

projectRouter.patch(
  "/update/:projectId",
  async (req: Request, res: Response) => {
    console.log(`Updating project with ID: ${req.params.projectId}`, req.body);
    updateProjectController(req, res);
  }
);

projectRouter.delete(
  "/delete/:projectId",
  async (req: Request, res: Response) => {
    console.log(`Deleting project with ID: ${req.params.projectId}`);
    deleteProjectController(req, res);
  }
);

projectRouter.patch(
  "/add-sessions/:projectId",
  async (req: Request, res: Response) => {
    console.log(
      `Adding sessions to project with ID: ${req.params.projectId}`,
      req.body
    );
    addSessionsToProjectController(req, res);
  }
);

projectRouter.patch(
  "/remove-sessions/:projectId",
  async (req: Request, res: Response) => {
    console.log(
      `Removing sessions to project with ID: ${req.params.projectId}`,
      req.body
    );
    removeSessionsToProjectController(req, res);
  }
);

projectRouter.patch(
  "/remove-pdf/:projectId",
  async (req: Request, res: Response) => {
    console.log(
      `Removing pdf to project with ID: ${req.params.projectId}`,
      req.body
    );
    removePdfToProjectController(req, res);
  }
);
