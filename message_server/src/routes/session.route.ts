import express from "express";
import {
  createSessionController,
  getAllSessionsController,
  deleteSessionController,
  updateSessionController,
  addOnArchivedController,
  getAllArchivedSessionsController,
  removeFromArchivedController,
  searchSessionsController,
  deleteAllSessionController,
  searchArchivedSessionsController,
} from "../controllers/user/session.controller";
import { validateJWT } from "../middlewares/validateJWT";
const session_router = express.Router();

session_router.post("/create", validateJWT, createSessionController);
session_router.get("/all", validateJWT, getAllSessionsController);
session_router.get("/search", validateJWT, searchSessionsController);
session_router.patch(
  "/update/:sessionId",
  validateJWT,
  updateSessionController
);
session_router.delete("/delete/all", validateJWT, deleteAllSessionController);
session_router.delete(
  "/delete/:sessionId",
  validateJWT,
  deleteSessionController
);

session_router.patch(
  "/archive/add/:sessionId",
  validateJWT,
  addOnArchivedController
);
session_router.get(
  "/archive/all",
  validateJWT,
  getAllArchivedSessionsController
);
session_router.delete(
  "/archive/remove/:sessionId",
  validateJWT,
  removeFromArchivedController
);
session_router.get(
  "/archive/search",
  validateJWT,
  searchArchivedSessionsController
);

export { session_router };
