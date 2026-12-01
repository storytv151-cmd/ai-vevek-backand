import express from "express";
import { auth_router } from "./auth.route";
import { user_router } from "./user.route";
import { adminRouter } from "./admin.route";
import { feedback_Router } from "./feedback.route";
import { upload_router } from "./upload.route";
import { subscriptionRoute } from "./subscription.route";

export const rootRouter = express.Router();

rootRouter.use("/admin", adminRouter);
rootRouter.use("/auth", auth_router);
rootRouter.use("/user", user_router);
rootRouter.use("/feedback", feedback_Router);
rootRouter.use("/upload", upload_router);
rootRouter.use("/subscription", subscriptionRoute);
