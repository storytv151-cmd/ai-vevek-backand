import express, { Request, Response } from "express";
import {
  createGptsForUsersController,
  getAllGptsForUsersController,
  getGptByIdForUsersController,
  updateGptByIdForUsersController,
  deleteGptByIdForUsersController,
  deleteAllGptsForUsersController,
  getAllCategoriesNamesController,
  giveRatingAndReviewController,
  searchGptsControllerOnMainServer,
} from "../controllers/GPTs.controller";

export const GPTsRouter = express.Router();

GPTsRouter.post("/create", async (req: Request, res: Response) => {
  console.log("Creating new GPT:", req.body);
  createGptsForUsersController(req, res);
});

GPTsRouter.get("/all", async (req: Request, res: Response) => {
  console.log("Fetching all GPTs with filters:", req.query);
  getAllGptsForUsersController(req, res);
});

GPTsRouter.delete("/all", async (req: Request, res: Response) => {
  console.log("Deleting all GPTs for user");
  deleteAllGptsForUsersController(req, res);
});

GPTsRouter.get("/search", async (req: Request, res: Response) => {
  console.log("Searching GPTs with query:", req.query);
  searchGptsControllerOnMainServer(req, res);
});

GPTsRouter.get("/categories", async (req: Request, res: Response) => {
  console.log("Fetching all GPT categories");
  getAllCategoriesNamesController(req, res);
});

GPTsRouter.post("/rate-review", async (req: Request, res: Response) => {
  console.log("Submitting GPT rating and review:", req.body);
  giveRatingAndReviewController(req, res);
});

GPTsRouter.get("/:id", async (req: Request, res: Response) => {
  console.log("Fetching GPT by ID:", req.params.id);
  getGptByIdForUsersController(req, res);
});

GPTsRouter.patch("/:id", async (req: Request, res: Response) => {
  console.log("Updating GPT with ID:", req.params.id);
  updateGptByIdForUsersController(req, res);
});

GPTsRouter.delete("/:id", async (req: Request, res: Response) => {
  console.log("Deleting GPT with ID:", req.params.id);
  deleteGptByIdForUsersController(req, res);
});
