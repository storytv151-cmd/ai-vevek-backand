import express, { Request, Response } from "express";
import { createSubscriptionController } from "../controllers/subscription.controller";

export const subscriptionRoute = express.Router();

subscriptionRoute.post("", async (req: Request, res: Response) => {
  console.log("Creating subscription");
  createSubscriptionController(req, res);
  // return res.status(200).json(users);
});
