import express, { Request, Response } from "express";
import {
  createSessionController,
  getAllSessionController,
  deleteSessionController,
  updateSessionController,
  addSessionInArchiveController,
  deleteSessionFromArchiveController,
  getAllArchivedSessionController,
  searchSessionController,
  deleteAllSessionController,
  searchArchivedSessionController,
} from "../controllers/session.controller";

export const sessionRouter = express.Router();

sessionRouter.post("/create", async (req: Request, res: Response) => {
  console.log("Creating session:", req.body);
  createSessionController(req, res);
});

sessionRouter.get("/all", async (req: Request, res: Response) => {
  console.log("Fetching all sessions");
  getAllSessionController(req, res);
});

sessionRouter.get("/search", async (req: Request, res: Response) => {
  console.log("Searching sessions");
  searchSessionController(req, res);
});

sessionRouter.patch(
  "/update/:sessionId",
  async (req: Request, res: Response) => {
    console.log(`Updating session with ID: ${req.params.sessionId}`, req.body);
    updateSessionController(req, res);
  }
);

sessionRouter.delete("/delete/all", async (req: Request, res: Response) => {
  console.log(`Deleting all sessions`);
  deleteAllSessionController(req, res);
});
sessionRouter.delete(
  "/delete/:sessionId",
  async (req: Request, res: Response) => {
    console.log(`Deleting session with ID: ${req.params.sessionId}`);
    deleteSessionController(req, res);
  }
);

sessionRouter.patch(
  "/archive/add/:sessionId",
  async (req: Request, res: Response) => {
    console.log(`Adding session with ID: ${req.params.sessionId} to archive`);
    addSessionInArchiveController(req, res);
  }
);

sessionRouter.get("/archive/search", async (req: Request, res: Response) => {
  console.log("Searching archived sessions");
  searchArchivedSessionController(req, res);
});

sessionRouter.delete(
  "/archive/remove/:sessionId",
  async (req: Request, res: Response) => {
    console.log(
      `Removing session with ID: ${req.params.sessionId} from archive`
    );
    deleteSessionFromArchiveController(req, res);
  }
);

sessionRouter.get("/archive/all", async (req: Request, res: Response) => {
  console.log(`Fetching all archived sessions`);
  getAllArchivedSessionController(req, res);
});
