import express from "express";
import {
  createGptsForUsersController,
  getAllGptsForUsersController,
  getGptByIdForUsersController,
  updateGptByIdForUsersController,
  deleteGptByIdForUsersController,
  deleteAllGptsForUsersController,
  getAllCategoriesNamesController,
  giveRatingAndReviewController,
  searchGPTsController,
} from "../controllers/user/GPTs.controller";
import { validateJWT } from "../middlewares/validateJWT";

const GPTs_router = express.Router();

GPTs_router.post("/create", validateJWT, createGptsForUsersController);

GPTs_router.get("/categories", validateJWT, getAllCategoriesNamesController);

GPTs_router.get("/all", validateJWT, getAllGptsForUsersController);

GPTs_router.delete("/all", validateJWT, deleteAllGptsForUsersController);

GPTs_router.post("/rate-review", validateJWT, giveRatingAndReviewController);

GPTs_router.get("/search", validateJWT, searchGPTsController);

GPTs_router.get("/:id", validateJWT, getGptByIdForUsersController);

GPTs_router.patch("/:id", validateJWT, updateGptByIdForUsersController);

GPTs_router.delete("/:id", validateJWT, deleteGptByIdForUsersController);

export { GPTs_router };
