import express from "express";
import { auth_router } from "./admin/auth.route";

const adminRouter = express.Router();

adminRouter.use("/Admin-Auth", auth_router);

export { adminRouter };
