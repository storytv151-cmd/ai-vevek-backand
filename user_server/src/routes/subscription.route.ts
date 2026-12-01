import express, { Router } from "express";
import { getSubscriptionController } from "../controllers/user/subscription.controller";
import { validateJWT } from "../middlewares/validateJWT";

export const subscriptionRoute: Router = express.Router();

subscriptionRoute.post(
  "/purchase-Subscription",
  validateJWT,
  getSubscriptionController
);
