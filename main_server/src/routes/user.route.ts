import express, { Request, Response } from "express";
import {
  createGuestUserController,
  getUsersController,
  createGoogleUserController,
  createAppleUserController,
  logoutUserController,
  deleteAccountController,
  userRequestForFeaturesController,
  getUsersSubscriptionController,
  emailAuthController,
} from "../controllers/user.controller";

export const userRouter = express.Router();

userRouter.get("/", async (req: Request, res: Response) => {
  console.log("Fetching users");
  getUsersController(req, res);
  // return res.status(200).json(users);
});

userRouter.get("/subscription", async (req: Request, res: Response) => {
  console.log("Fetching users");
  getUsersSubscriptionController(req, res);
  // return res.status(200).json(users);
});

userRouter.post("/guest", async (req: Request, res: Response) => {
  console.log("Creating guest user:", req.body);

  createGuestUserController(req, res);
});

userRouter.post("/google", async (req: Request, res: Response) => {
  console.log("Creating google user:", req.body);

  await createGoogleUserController(req, res);

  // console.log("Created user:", user);

  // return res.status(201).set("x-auth-token", token).json(user);
});

userRouter.post("/apple", async (req: Request, res: Response) => {
  console.log("Creating apple user:", req.body);

  await createAppleUserController(req, res);

  // return res.status(201).set("x-auth-token", token).json(user);
});

// Email + password login (body is not logged: it contains the password)
userRouter.post("/email/signup", async (req: Request, res: Response) => {
  await emailAuthController("signup", req, res);
});

userRouter.post("/email/login", async (req: Request, res: Response) => {
  await emailAuthController("login", req, res);
});

userRouter.post("/logout", async (req: Request, res: Response) => {
  console.log("Logging out user:", req.body);
  logoutUserController(req, res);
});

userRouter.delete("/delete", async (req: Request, res: Response) => {
  console.log("Deleting user account:", req.body);
  deleteAccountController(req, res);
});

userRouter.post("/request-for-feature", async (req: Request, res: Response) => {
  console.log("user request for feature:", req.body);
  userRequestForFeaturesController(req, res);
});
