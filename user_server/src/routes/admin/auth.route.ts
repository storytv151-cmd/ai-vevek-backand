import express from "express";
import {
  loginController,
  registerController,
} from "../../controllers/admin/auth.controller";
const auth_router = express.Router();

auth_router.post("/register", registerController);
auth_router.post("/loging", loginController);

export { auth_router };
