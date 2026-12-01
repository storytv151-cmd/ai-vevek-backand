import express from "express";
import { sendNotificationController } from "../controllers/notification.controller";

const notification_router = express.Router();

notification_router.post("/send", sendNotificationController);

export { notification_router };
